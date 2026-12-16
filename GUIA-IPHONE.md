# Usar MhVida y MhFitness en el iPhone

Con esta guía las dos apps quedan instaladas en tu iPhone, cada una con su icono (ámbar MhVida, verde MhFitness). Puedes instalar solo una si quieres. Cada app se abre aunque el PC esté apagado, te deja apuntar cosas y, cuando el iPhone vuelve a estar en la wifi de casa con el PC encendido, se pone al día en los dos sentidos. Todo ocurre dentro de tu casa: no interviene ningún servicio de internet.

## Por qué hace falta un certificado

Safari solo deja que una web se guarde en el iPhone para funcionar sin conexión si llega por una conexión cifrada (`https`). Para cifrar, el servidor tiene que presentar un certificado, y el iPhone tiene que fiarse de quien lo firma.

Las webs normales usan certificados firmados por empresas en las que Apple ya confía. Tu PC no puede conseguir uno de esos para una dirección de casa, así que hace de su propia autoridad:

1. **Tu PC crea una «autoridad» propia.** Son dos archivos: uno público (`ca.crt`) y una clave privada (`ca.key`) que nunca sale del PC.
2. **Con ella firma el certificado de la app.** Es lo que el servidor enseña al iPhone en cada conexión.
3. **Tú instalas la parte pública en el iPhone.** Le estás diciendo: «fíate de lo que firme mi PC».

A partir de ahí, lo que viaja entre el iPhone y el PC va cifrado, y el iPhone trata la app como una web segura y la deja instalarse.

## Qué puede hacer ese certificado y qué no

- **Solo vale para direcciones de red local** (las de tu casa: `192.168.x.x`, `10.x.x.x`, `172.16–31.x.x` y nombres acabados en `.local`). Está limitado así a propósito: aunque alguien robase la clave privada de tu PC, no podría usarla para hacerse pasar por tu banco ni por ninguna web de internet. Está comprobado: un certificado falso para una web de internet firmado con esta autoridad se rechaza.
- **No da acceso a tu iPhone.** No instala ninguna app ni permite leer nada del teléfono. Solo cambia de quién se fía Safari.
- **No envía nada a nadie.** Se crea con OpenSSL en tu PC, sin cuentas ni servidores externos.
- **Se quita cuando quieras:** Ajustes → General → VPN y gestión de dispositivos → el perfil «Mi Vida Organizada (certificado de casa)» → Eliminar perfil.

Además del certificado hay una **clave de acceso**. El certificado cifra la conexión; la clave decide quién entra. Sin ella, otro dispositivo conectado a tu wifi no puede leer ni cambiar tus datos.

## Paso a paso

### En el PC

1. Abre la carpeta de la app y haz doble clic en `iniciar.bat`.
2. Si Windows pregunta si permites el acceso a la red, marca **Redes privadas** y pulsa **Permitir acceso**. Sin esto el iPhone no puede llegar al PC. Si no pregunta y el iPhone no carga nada, mira «El cortafuegos de Windows» más abajo.
3. Deja abierta la ventana negra. Muestra tres cosas que vas a necesitar: la dirección del certificado, la dirección de la app y la clave de acceso.

### En el iPhone (conectado a la wifi de casa)

4. **Descarga el certificado.** Abre Safari y escribe la dirección del paso 1 de la ventana (algo como `http://192.168.0.113:5175`). Pulsa **Descargar el certificado** y después **Permitir**.
5. **Instálalo.** Abre Ajustes. Arriba aparece **Perfil descargado**: entra, pulsa **Instalar**, pon tu código del iPhone y confirma. Avisará de que el certificado «no está verificado»: es normal, porque lo ha firmado tu PC y no una empresa.
6. **Actívalo.** Ve a Ajustes → General → Información → **Ajustes de confianza de certificados** (al final del todo) y activa el interruptor de «Mi Vida Organizada (certificado de casa)». Sin este paso el certificado está instalado pero Safari no lo usa.
7. **Abre la página de las apps.** En Safari, escribe la dirección del paso 2 de la ventana (algo como `https://mi-pc.local:5443`). Si no carga, usa la alternativa con números que aparece debajo. Verás dos botones, **MhVida** y **MhFitness**: pulsa el de la app que vas a instalar.
8. **Pon la clave.** La app mostrará un aviso amarillo: pulsa **Escribir la clave**, teclea la clave de acceso de la ventana (distingue mayúsculas) y pulsa **Usar esta clave**. Deberían aparecer tus datos.
9. **Instálala.** Con la app abierta (no en la página de los dos botones), pulsa el botón Compartir y elige **Añadir a pantalla de inicio**. Tendrás un icono como el de cualquier app.
10. **Abre la app desde el icono**, con el PC todavía encendido. Esta primera apertura es la que descarga tus datos a la app instalada. Si te pide la clave otra vez, escríbela: en iPhone cada app instalada y Safari guardan sus datos por separado.
11. **La otra app:** vuelve a Safari y repite los pasos 7 a 10 pulsando el otro botón. La clave es la misma para las dos.

El certificado (pasos 4 a 6) solo se instala una vez y sirve para las dos apps. Sigue llamándose «Mi Vida Organizada (certificado de casa)»: es el mismo de antes y no hace falta cambiarlo.

## Si tenías instalada la app de antes («Mi Vida»)

La app única de antes ya no existe en el servidor. Para pasar a las dos nuevas:

1. **Antes de nada, en el PC:** reparte tus datos con `python herramientas/separar_estado.py` (ver [DESARROLLO.md](DESARROLLO.md)). Sin ese paso el servidor no arranca.
2. **Abre una vez el icono viejo** con el PC encendido, si quieres: se da cuenta de que ya no existe, borra su copia guardada y te manda a la página de las dos apps. No sube nada al PC, así que no puede estropear los datos nuevos.
3. **Bórralo:** mantén pulsado el icono viejo → **Eliminar app**. Tus datos no se pierden: están en el PC, en los archivos de las apps nuevas.
4. **Instala las dos nuevas** con los pasos 7 a 11.

Si apuntaste algo en el iPhone con la app vieja sin conexión y no llegó a sincronizarse antes de separar, eso se queda en la app vieja: ábrela con el PC encendido **antes** de separar los datos para que lo suba.

## El día a día

- **PC apagado o fuera de casa:** cada app se abre y funciona. Un aviso arriba indica que no hay conexión con el PC. Lo que apuntes se guarda en el iPhone.
- **De vuelta en casa con el PC encendido:** abre la app. Envía lo apuntado y recibe lo que hayas cambiado en el PC. Si cambiaste cosas en los dos sitios, se juntan sin perder nada; si tocaste el mismo elemento en los dos, vale el último en sincronizar.
- **La sincronización ocurre con la app abierta.** El iPhone no deja sincronizar en segundo plano.
- **Avisos de los recordatorios:** en el Inicio de MhVida, pulsa «Activar avisos en este dispositivo» (en la app instalada, no en Safari) y acepta. Pulsa «Probar aviso»: en unos segundos te llega uno. Desde entonces el PC te avisa a la hora de cada recordatorio, **aunque la app esté cerrada**, y repite cada hora y media hasta que pongas el tick. Si está configurado el servicio de avisos en la nube (`avisos-nube/README.md`), no hace falta el PC encendido. Si no, los avisos salen del PC: tiene que estar encendido y con internet (el iPhone puede estar fuera de casa), y un tick puesto fuera de casa no le llega hasta que vuelvas a la wifi; mientras, el aviso dirá «Ya está marcado».
- **Documentos:** los archivos que adjuntas (PDF, Word, fotos…) se quedan en el dispositivo donde los adjuntas. En el otro verás su ficha con «En otro dispositivo»; para llevarlos, usa Ajustes → «Descargar datos» y «Cargar datos».

## Si algo no funciona

| Qué pasa | Qué mirar |
| --- | --- |
| La dirección del certificado no carga | El iPhone tiene que estar en la wifi de casa, no con datos móviles. La ventana negra debe seguir abierta. Si es así, es el cortafuegos: mira el apartado siguiente. |
| Safari dice que la conexión no es privada | Falta el paso 6: activar la confianza del certificado. |
| La dirección con `.local` no carga | Usa la dirección con números que aparece debajo en la ventana. |
| La app no se abre sin conexión | Tienes que haberla abierto al menos una vez desde el icono con el PC encendido. |
| El icono abre la página de los dos botones | Lo añadiste a la pantalla de inicio desde esa página. Bórralo, entra en la app y añádela desde ahí. |
| Dejó de conectar de un día para otro | Es probable que el router le haya dado otra dirección al PC. Mira el apartado siguiente. |

## El cortafuegos de Windows

Si Windows no pregunta por el acceso a la red y el iPhone no carga ninguna de las direcciones, el cortafuegos está bloqueando a Python. Suele pasar cuando alguna vez se pulsó «Cancelar» en esa pregunta: Windows guarda reglas de bloqueo llamadas `python.exe` y no vuelve a preguntar. Una regla de bloqueo gana siempre a una de permiso.

Se arregla con dos comandos en una ventana de PowerShell **abierta como administrador** (Windows + X → «Windows PowerShell (Administrador)»; el título debe empezar por «Administrador:»):

```powershell
New-NetFirewallRule -DisplayName "Mi Vida Organizada" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5175,5443 -Profile Private -RemoteAddress LocalSubnet
```

```powershell
Get-NetFirewallRule -DisplayName "python.exe" | Where-Object { $_.Action -eq "Block" -and $_.Profile -match "Private" } | Disable-NetFirewallRule
```

El primero permite solo los dos puertos de la app, solo en redes privadas y solo desde la red de casa. El segundo desactiva (no borra) las reglas que bloquean Python en redes privadas; sin ellas, Windows sigue bloqueando todo lo que no tenga permiso expreso.

Para deshacerlo:

```powershell
Remove-NetFirewallRule -DisplayName "Mi Vida Organizada"
Get-NetFirewallRule -DisplayName "python.exe" | Enable-NetFirewallRule
```

## Que la dirección del PC no cambie

La app instalada recuerda la dirección con la que la añadiste. Si usaste la que acaba en `.local`, no depende de los números y no tienes que hacer nada.

Si tuviste que usar la dirección con números, el router puede cambiársela al PC al cabo de un tiempo. Para evitarlo, entra en la configuración de tu router y reserva la dirección actual para el PC (suele llamarse «reserva DHCP» o «IP fija»). Si aun así cambia algún día, repite los pasos 7 a 11 con la dirección nueva: el certificado no hay que reinstalarlo.

## Mantenimiento

- **Renovación:** Apple no acepta certificados de más de 398 días. El de la app se renueva solo al arrancar cuando le queda menos de un mes. No tienes que tocar el iPhone, porque el iPhone se fía de la autoridad y esa dura 10 años.
- **Dónde está todo:** en `datos/certificados/` (certificados) y `datos/clave.txt` (clave de acceso). No compartas esa carpeta ni la subas a ningún sitio.
- **Empezar de cero:** borra `datos/certificados/` y vuelve a arrancar. Se crea una autoridad nueva y hay que repetir los pasos 4 a 6 en el iPhone (y eliminar el perfil antiguo).
- **Cambiar la clave de acceso:** borra `datos/clave.txt` y arranca de nuevo. Tendrás que escribir la clave nueva en el iPhone.

## Avisos de descanso con música (atajo «Descanso»)

Una web que reproduce sonido pausa Spotify, y si no reproduce nada, el iPhone la congela al salir de ella y no avisa. La salida es usar el **temporizador del propio iPhone**, que suena por encima de la música (la baja un poco), vibra y funciona con el móvil bloqueado. La app lo lanza con un atajo de la app **Atajos** llamado exactamente `Descanso`.

### Crear el atajo (una sola vez)

1. Abre la app **Atajos** del iPhone y pulsa **+** (arriba a la derecha).
2. Arriba, pulsa el nombre del atajo y ponle **Descanso** (con la D mayúscula y sin nada más).
3. Pulsa **Añadir acción**, busca **Iniciar temporizador** y elígela.
4. En la acción verás «Iniciar temporizador **1 hora**». Pulsa en **1**, borra el número y elige la variable **Entrada del atajo**. Luego pulsa **horas** y elige **segundos**. Debe quedar «Iniciar temporizador **Entrada del atajo** segundos».
5. Pulsa **OK**. Para comprobar que funciona, abre el atajo desde Atajos: como no recibe nada, no hará nada. La prueba real es desde la app.

### Usarlo desde la app

En **Gimnasio → Entreno**, dentro de la tarjeta del descanso (solo aparece en iPhone y iPad) hay dos botones:

- **Temporizador de iOS · 1:30:** lanza el atajo con los segundos que tenga el descanso en ese momento.
- **Al marcar una serie:** si lo pones en «lo abre solo», cada vez que marques una serie se lanza el atajo. En este modo la app **no reproduce ningún sonido**, para que Spotify siga sonando.

La primera vez, el iPhone puede preguntar si quieres abrir Atajos: pulsa **Abrir**. Después de lanzarlo, vuelve a la app (desliza desde abajo o toca la app de nuevo): el temporizador sigue en marcha por su cuenta y sonará al terminar.

### Sin salir de la app: el toque en la espalda

Abrir Atajos cada vez interrumpe. Hay una forma de lanzar el temporizador sin salir de la app:

1. Crea otro atajo llamado **Descanso 90** con una sola acción: **Iniciar temporizador 90 segundos** (pon el número fijo, sin variable).
2. Ve a **Ajustes → Accesibilidad → Tocar → Tocar atrás**, elige **Tocar dos veces** y selecciona el atajo **Descanso 90**.
3. Al marcar una serie, da dos toques en la parte de atrás del iPhone y el temporizador arranca sin cambiar de pantalla. Si el móvil lleva funda gruesa, puede que no detecte los toques.

También puedes asignar el atajo al **Botón de acción** (iPhone 15 Pro y posteriores) o añadirlo al **Centro de control**.

### Si algo no va

- **No hace nada al pulsar el botón de la app:** comprueba que el atajo se llama exactamente `Descanso` y que existe en la app Atajos.
- **Suena pero Spotify se pausa:** pon «Al marcar una serie» en «no lo abre» y usa el toque en la espalda; con el modo automático la app no debe tocar el audio.
- **El temporizador no vibra:** revisa Ajustes → Sonidos y vibración, y que el modo Concentración no esté silenciando el reloj.
- **No sale el aviso al terminar:** en Ajustes → Notificaciones → **Reloj**, activa las notificaciones y el sonido.
