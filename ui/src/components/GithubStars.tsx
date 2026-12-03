import { useEffect, useState } from 'react'

type Props = { repo: string; primary?: boolean }

/** `star on github`, with the live count when the API answers. Plain link otherwise. */
export function GithubStars({ repo, primary = false }: Props) {
  const [stars, setStars] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const slug = repo.replace('https://github.com/', '')
    fetch(`https://api.github.com/repos/${slug}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { stargazers_count?: number } | null) => {
        if (typeof data?.stargazers_count === 'number') setStars(data.stargazers_count)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [repo])

  return (
    <a className={primary ? 'lb-btn lb-btn--primary' : 'lb-btn'} href={repo}>
      star on github{stars !== null && ` · ${stars}`}
    </a>
  )
}
