import { ProjectCard } from './ProjectCard'

export type ProjectItem = { name: string; builds: string; languages: string[]; first: boolean }

export function ProjectList({ projects }: { projects: readonly ProjectItem[] }) {
  return (
    <div className="lb-projects">
      {projects.map((p) => (
        <ProjectCard key={p.name} {...p} />
      ))}
    </div>
  )
}
