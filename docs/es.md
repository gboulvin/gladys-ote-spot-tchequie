# OTE spot (Chequia)

Precios spot de la electricidad checa (mercado diario de OTE), para tarifas indexadas. Solo Chequia, sin cuenta ni clave de API: la integración lee los datos públicos del mercado OTE (un precio por cuarto de hora, en EUR/MWh) y el tipo de cambio diario del CNB.

## Instalación

1. En Gladys, abra **Integraciones** y después la tienda de integraciones externas.
2. Busque **OTE spot (Tchéquie)** y pulse **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración**:

- **Moneda de los precios**: CZK (por defecto) o EUR, para el precio por kWh.
- **Horas baratas al día**: cuántas de las horas más baratas del día forman un «periodo barato» (4 por defecto, 0 lo desactiva).
- **Tipo EUR/CZK de reserva**: solo se usa mientras no se pueda descargar el tipo del CNB.
- Botón **Probar la conexión con OTE**: muestra el precio actual.

## Uso

Cree el dispositivo **OTE spot price (Czechia)** desde el descubrimiento. Ofrece el precio actual por kWh en su moneda, el precio actual en EUR/MWh y el precio medio del día. Los valores se actualizan cada cuarto de hora y se guardan en el historial. OTE publica los precios del día siguiente hacia las 13:00 (hora de Praga).

Son los precios brutos del mercado: no incluyen peajes, impuestos ni el margen de su comercializadora.

## Escenas y paneles

**Disparadores**

- **Precios de mañana publicados**: variables `date`, `min_price`, `max_price`, `average_price`, `currency`, `cheapest_hour_start`.
- **Periodo barato iniciado**: se emite cuando el cuarto de hora actual entra en las horas más baratas del día. Filtro por momento del día (noche, mañana, tarde, noche). Variables `price`, `price_eur_mwh`, `currency`, `until`, `day_part`.

**Acciones**

- **Actualizar los precios**: vuelve a descargar los datos. Salidas `slots_today`, `slots_tomorrow`.
- **Buscar el periodo más barato**: busca la serie de horas más barata (duración, horizonte de búsqueda). Salidas `found`, `date`, `start`, `end`, `average_price`, `currency`.

**Widget**: **Precios spot** muestra el precio actual, el mínimo, máximo y media del día, la hora más barata próxima y la curva de los próximos precios.

## Ayuda

¿Una pregunta o un problema? Pregúntela en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-ote-spot-tchequie/issues).
