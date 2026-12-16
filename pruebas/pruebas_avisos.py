"""Pruebas de avisos.py (avisos con la app cerrada). Solo biblioteca estándar:

    python -m unittest pruebas/pruebas_avisos.py

Comprueba la criptografía con los valores oficiales de los RFC (si un solo bit estuviera mal, Apple o Google
rechazarían el aviso o el móvil no podría descifrarlo) y la lógica de cuándo se avisa.
"""
import json
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import avisos as A  # noqa: E402

UA_PUBLICA = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"
AUTH = "BTBZMqHH6r4Tts7J_aSIgg"


def instante(hhmm, dia="2026-12-01"):
    """Segundos desde 1970 de ese día y hora en la hora local de este PC (las pruebas usan zona vacía)."""
    return datetime.fromisoformat(f"{dia}T{hhmm}:00").timestamp()


class Cripto(unittest.TestCase):
    def test_rfc8291_ejemplo_oficial(self):
        cuerpo = A.cifrar(b"When I grow up, I want to be a watermelon", UA_PUBLICA, AUTH,
                          sal=A.de_b64u("DGv6ra1nlYgDCS1FRnbzlw"),
                          efimera=int.from_bytes(A.de_b64u("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big"))
        self.assertEqual(A.b64u(cuerpo),
                         "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_"
                         "yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN")

    def test_aes_gcm_vector_nist(self):
        # «Test Case 2» de la especificación de GCM: clave, nonce y texto a cero.
        self.assertEqual(A.aes_gcm_cifrar(bytes(16), bytes(12), bytes(16)).hex(),
                         "0388dace60b6a392f328c2b971b2fe78" "ab6e47d42cec13bdf53a67b21257bddf")

    def test_firma_vapid(self):
        privada, publica = A.nueva_clave()
        firma = A.firmar(privada, b"mensaje")
        self.assertTrue(A.verificar(publica, b"mensaje", firma))
        self.assertFalse(A.verificar(publica, b"otro", firma))

    def test_jwt_vapid(self):
        with tempfile.TemporaryDirectory() as d:
            v = A.Vapid(d)
            cab = v.cabecera("https://web.push.apple.com/QGuQyavXut")
            jwt = cab.split("t=")[1].split(",")[0]
            cabeza, carga, firma = jwt.split(".")
            datos = json.loads(A.de_b64u(carga))
            self.assertEqual(datos["aud"], "https://web.push.apple.com")
            self.assertTrue(datos["sub"].startswith(("https://", "mailto:")))
            self.assertTrue(A.verificar(v.publica, f"{cabeza}.{carga}".encode(), A.de_b64u(firma)))
            self.assertEqual(A.Vapid(d).clave_publica, v.clave_publica, "la clave se guarda y se reutiliza")

    def test_rechaza_clave_fuera_de_la_curva(self):
        mala = A.b64u(b"\x04" + (1).to_bytes(32, "big") + (2).to_bytes(32, "big"))
        with self.assertRaises(ValueError):
            A.cifrar(b"x", mala, AUTH)


class Validacion(unittest.TestCase):
    def test_solo_servicios_push_conocidos(self):
        self.assertTrue(A.endpoint_valido("https://web.push.apple.com/abc"))
        self.assertTrue(A.endpoint_valido("https://fcm.googleapis.com/fcm/send/abc"))
        self.assertFalse(A.endpoint_valido("http://web.push.apple.com/abc"))
        self.assertFalse(A.endpoint_valido("https://192.168.1.1/admin"))
        self.assertFalse(A.endpoint_valido("https://evil.com/.push.apple.com"))
        self.assertFalse(A.endpoint_valido("https://push.apple.com.evil.com/"))

    def test_plan_limpia_lo_que_no_vale(self):
        p = A.plan_valido({"zona": "Europe/Madrid", "recordatorios": [{"id": "a", "titulo": "Pastilla", "hora": "08:00"},
                                                                       {"id": "b", "titulo": "x", "hora": "ocho"}],
                           "hechos": {"2026-12-01": ["a"], "mal": ["b"]}})
        self.assertEqual([r["id"] for r in p["recordatorios"]], ["a"])
        self.assertEqual(p["hechos"], {"2026-12-01": ["a"]})


class Calendario(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.salidas = []
        self.av = A.Avisos(self.dir.name, enviar=lambda s, datos: self.salidas.append((s["endpoint"], datos)) or
                           (410 if "caducada" in s["endpoint"] else 201))
        _, ua = A.nueva_clave()
        self.sub = {"endpoint": "https://web.push.apple.com/movil", "keys": {"p256dh": A.b64u(A.punto_a_bytes(ua)), "auth": AUTH}}
        self.plan = {"zona": "", "recordatorios": [{"id": "a", "titulo": "Pastilla", "hora": "08:00"},
                                                   {"id": "b", "titulo": "Vitaminas", "hora": "10:00"}], "hechos": {}}
        self.av.suscribir("organizacion|local", self.sub, self.plan)

    def tearDown(self):
        self.dir.cleanup()

    def avisa(self, hhmm):
        self.salidas.clear()
        self.av.comprobar(instante(hhmm))
        return [r["titulo"] for _, d in self.salidas for r in d["items"]]

    def test_avisa_a_su_hora_y_repite_hasta_el_tick(self):
        self.assertEqual(self.avisa("07:59"), [])
        self.assertEqual(self.avisa("08:00"), ["Pastilla"])
        self.assertEqual(self.avisa("08:30"), [], "a la media hora ya no repite")
        self.assertEqual(self.avisa("09:29"), [], "antes de la hora y media no repite")
        self.assertEqual(self.avisa("09:30"), ["Pastilla"], "a la hora y media repite")
        self.assertEqual(self.avisa("10:00"), ["Pastilla", "Vitaminas"], "uno nuevo sale en cuanto llega su hora")
        self.av.poner_plan("organizacion|local", {**self.plan, "hechos": {"2026-12-01": ["a"]}})
        self.assertEqual(self.avisa("11:30"), ["Vitaminas"], "el marcado ya no sale")
        self.av.poner_plan("organizacion|local", {**self.plan, "hechos": {"2026-12-01": ["a", "b"]}})
        self.assertEqual(self.avisa("13:00"), [], "con todo marcado, silencio")
        self.assertEqual(self.avisa("23:59"), [])

    def test_cada_dia_empieza_de_cero(self):
        self.av.poner_plan("organizacion|local", {**self.plan, "hechos": {"2026-12-01": ["a", "b"]}})
        self.assertEqual(self.avisa("12:00"), [])
        self.salidas.clear()
        self.av.comprobar(instante("08:05", "2026-12-02"))
        self.assertEqual([r["titulo"] for _, d in self.salidas for r in d["items"]], ["Pastilla"])

    def test_cuentas_separadas_y_un_dispositivo_en_un_solo_espacio(self):
        self.av.suscribir("organizacion|cuenta:ana", self.sub, {**self.plan, "recordatorios": []})
        self.assertFalse(self.av.suscrito("organizacion|local", self.sub["endpoint"]))
        self.assertTrue(self.av.suscrito("organizacion|cuenta:ana", self.sub["endpoint"]))
        self.assertEqual(self.avisa("12:00"), [], "la cuenta no tiene recordatorios")

    def test_olvida_los_dispositivos_que_ya_no_existen(self):
        caducada = {**self.sub, "endpoint": "https://web.push.apple.com/caducada"}
        self.av.suscribir("organizacion|local", caducada)
        self.avisa("08:00")
        self.assertFalse(self.av.suscrito("organizacion|local", caducada["endpoint"]))
        self.assertTrue(self.av.suscrito("organizacion|local", self.sub["endpoint"]))

    def test_se_guarda_en_disco(self):
        otro = A.Avisos(self.dir.name, enviar=lambda s, d: 201)
        self.assertTrue(otro.suscrito("organizacion|local", self.sub["endpoint"]))
        self.assertEqual(otro.espacios["organizacion|local"]["plan"]["recordatorios"][0]["titulo"], "Pastilla")

    def test_plan_sin_dispositivos_no_se_guarda(self):
        self.assertFalse(self.av.poner_plan("fitness|local", self.plan))


if __name__ == "__main__":
    unittest.main()
