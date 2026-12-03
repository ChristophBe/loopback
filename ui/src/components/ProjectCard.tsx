import { Chip } from './Chip'

type Props = { name: string; builds: string; languages: string[]; first: boolean }

export function ProjectCard({ name, builds, languages, first }: Props) {
  return (
    <article className={first ? 'lb-project lb-project--first' : 'lb-project'}>
      <p className="lb-label">{first ? '✓ first version' : '· later'}</p>
      <h3>{name}</h3>
      <p>{builds}</p>
      <p className="lb-project__langs">
        {languages.map((l) => (
          <Chip key={l} active={first}>
            {l}
          </Chip>
        ))}
      </p>
    </article>
  )
}
