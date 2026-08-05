# La palabra "UNIVERSIDAD" en la nota 217

El lector preguntó en qué nos basamos para escribir "UNIVERSIDAD" en el cuerpo.

## Hallazgo

Aparece dos veces, y en las dos es el **nombre del medio original** —
`semanariouniversidad.com`, que firma sus notas como "UNIVERSIDAD" — copiado
literalmente desde la fuente:

1. "Así quedó evidenciado en una serie de oficios, correos electrónicos entre
   funcionarios y una grabación a la que **UNIVERSIDAD** tuvo acceso."
2. "**UNIVERSIDAD** también preguntó al funcionario por qué razón se actuó de
   esta manera considerada 'absolutamente ilegal'…"

No hay ninguna universidad involucrada en la historia. Son frases en las que el
medio original habla **de sí mismo** en primera persona institucional.

## Causa

Efecto directo del cambio de fidelidad: al pedirle al redactor que siga el
original párrafo por párrafo conservando datos y citas, también arrastra las
autorreferencias del medio. `sanitizeBody` bloquea dominios (`crhoy.com`) y
líneas "Fuente:", pero no el **nombre editorial** del medio dentro de una frase.

Consecuencia grave: la nota le atribuye a un tercero un trabajo periodístico que
PatriaCR no hizo, y el lector no entiende de qué universidad se habla.

## Corrección

1. Detectar las autorreferencias del medio de origen y reescribirlas en tercera
   persona: "una grabación a la que tuvo acceso el medio que reveló el caso".
2. Instruir al redactor para que nunca copie el nombre del medio ni hable en
   nombre de él.
3. Cubrir con vitest los casos de `semanariouniversidad` (UNIVERSIDAD),
   `crhoy.com` (CRHoy), `La Nación`, `Diario Extra`, `Delfino.cr`.

## Barrido de la base: 4 notas de 132 afectadas

197 y 209 (nacion.com), 217 y 218 (semanariouniversidad.com). Al revisar el
resultado aparecen **dos defectos de redacción del reemplazo**:

1. Concordancia: *"según confirmó a **el** medio que reveló el caso el
   Ministerio"* — falta la contracción "al".
2. Falta de tilde: el texto insertado dice "revelo" en lugar de "reveló", porque
   la constante se escribió sin acento.

Además, en 197 y 209 el giro correcto no es "el medio que reveló el caso" sino
algo más natural para una consulta rutinaria: *"según confirmó el Ministerio de
Seguridad"* (la atribución al medio es prescindible cuando el hecho ya viene
atribuido a la fuente oficial). Conviene:

- Poner la tilde en la constante.
- Manejar la contracción `a el` -> `al` y `de el` -> `del` tras sustituir.
- Para los patrones "confirmó a X" / "consultó X", preferir eliminar la mención
  cuando el sujeto real de la frase ya es la fuente oficial.

## Segundo barrido: la 197 sigue con "a el"

Tres de las cuatro quedaron bien:

- 209: "el medio que reveló el caso consultó a la CCSS" — correcto.
- 217: "una grabación a la que tuvo acceso el medio que reveló el caso" — correcto.
- 218: "advierte en entrevista con el medio que reveló el caso" — correcto.

197 conserva *"según confirmó **a el** medio que reveló el caso el Ministerio"*.
La causa: el texto guardado ya decía "a el medio que revelo el caso" **sin
tilde**, y `fixContractions` busca la variante acentuada. En el barrido el
reemplazo de tilde corre *después* de `stripOutletVoice`, así que la contracción
ya no se vuelve a evaluar. Además la frase original era "confirmó a La Nación
el Ministerio", que la regla de fuente oficial debería haber dejado como
"confirmó el Ministerio": no disparó porque el texto guardado ya tenía el
sustituto en lugar del nombre del medio.

Corrección: aplicar la reparación de literales **antes** de `stripOutletVoice`,
y añadir la variante sin tilde a `fixContractions`.
