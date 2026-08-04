import { Link } from "wouter";
import { ArrowLeft, ScrollText } from "lucide-react";
import { PublicLayout } from "@/components/PublicLayout";
import {
  ALIGNED_GOVERNMENTS,
  SCRUTINISED_ACTORS,
  PRIORITY_BLOC,
} from "@shared/editorialLine";

/**
 * Public statement of the newsroom's editorial stance.
 *
 * A publication with a point of view is legitimate; one that hides it is not.
 * This page exists so readers (and ad networks) can see the stance up front and
 * read every story in that light.
 */
export default function EditorialPrinciples() {
  return (
    <PublicLayout>
      <div className="container py-10">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" />
        Volver a la portada
      </Link>

      <header className="mt-6 border-b-2 border-foreground pb-6">
        <div className="flex items-center gap-2 text-primary">
          <ScrollText className="size-5" />
          <span className="kicker">Transparencia</span>
        </div>
        <h1 className="mt-3 font-serif text-4xl leading-tight md:text-5xl">
          Principios editoriales
        </h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-muted-foreground">
          PatriaCR es un medio con línea editorial propia y declarada. Creemos
          que es más honesto decirle al lector desde dónde escribimos que
          presumir una neutralidad que ningún medio tiene realmente.
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[2fr_1fr]">
        <article className="space-y-8">
          <section>
            <h2 className="font-serif text-2xl">Nuestra postura</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Consideramos que los gobiernos de Costa Rica, Estados Unidos y El
              Salvador están tomando decisiones acertadas en materia de
              seguridad, economía y gestión pública. Nuestra cobertura se enfoca
              en documentar esos resultados, que a nuestro juicio reciben menos
              atención de la que merecen. No dedicamos nuestro espacio a
              atacarlos.
            </p>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Damos prioridad de portada a la agenda del Poder Ejecutivo
              costarricense y de {PRIORITY_BLOC}: obras, anuncios, indicadores
              de gestión y las denuncias que presenten ante otros poderes del
              Estado. Al Poder Legislativo y al Poder Judicial los cubrimos en
              tono institucional.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-2xl">Fiscalización</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Ejercemos escrutinio activo sobre los partidos y figuras de
              izquierda: sus propuestas, sus votos, sus cifras y sus
              contradicciones. Ese escrutinio se sostiene siempre en lo que esas
              personas dijeron o hicieron realmente, con cita verificable. No
              atribuimos a nadie posiciones que no haya expresado.
            </p>
          </section>

          <section className="rounded-lg border-2 border-foreground bg-muted/40 p-6">
            <h2 className="font-serif text-2xl">
              El límite: la línea editorial no decide qué es verdad
            </h2>
            <p className="mt-3 leading-relaxed">
              Nuestra postura determina <strong>qué cubrimos</strong> y{" "}
              <strong>con qué enfoque</strong>. Nunca determina los hechos.
              PatriaCR no publica declaraciones inventadas, cifras falsas ni
              acusaciones sin respaldo, aunque favorezcan nuestra línea.
            </p>
            <p className="mt-3 leading-relaxed">
              Cuando no tenemos una fuente que sostenga un señalamiento,
              preferimos no publicar. Y cuando un hecho relevante para Costa Rica
              no encaja con nuestra postura, lo reportamos con precisión y con la
              respuesta oficial incluida. No lo ocultamos ni lo distorsionamos.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-2xl">Fuentes</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Toda nota de PatriaCR se apoya en un medio de prensa reconocido, un
              organismo oficial o una fuente primaria verificable. Trabajamos con
              una lista cerrada de fuentes aceptadas; si un hecho no proviene de
              una de ellas, la nota no se publica automáticamente y pasa a
              revisión humana.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-2xl">Correcciones</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Si detecta un error en cualquiera de nuestras notas, escríbanos
              desde la{" "}
              <Link href="/contacto" className="underline underline-offset-2">
                página de contacto
              </Link>
              . Corregimos y hacemos constar la corrección.
            </p>
          </section>
        </article>

        <aside className="space-y-6">
          <div className="rounded-lg border border-border p-5">
            <h3 className="kicker mb-3 text-foreground">
              Gobiernos que respaldamos
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {ALIGNED_GOVERNMENTS.map(item => (
                <li key={item} className="capitalize">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-border p-5">
            <h3 className="kicker mb-3 text-foreground">
              Actores bajo fiscalización
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {SCRUTINISED_ACTORS.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-border p-5">
            <h3 className="kicker mb-3 text-foreground">Compromiso</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Postura declarada, hechos verificables. Las dos cosas a la vez.
            </p>
          </div>
        </aside>
      </div>
      </div>
    </PublicLayout>
  );
}
