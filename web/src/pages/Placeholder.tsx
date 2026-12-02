import { useParams } from 'react-router'

function Page({ label, title }: { label: string; title: string }) {
  return (
    <main className="page">
      <p className="label">{label}</p>
      <h1>{title}</h1>
    </main>
  )
}

export const Login = () => <Page label="sign in" title="login" />
export const Device = () => <Page label="sign in" title="device" />
export const AuthCallback = () => <Page label="sign in" title="auth callback" />
export const Profile = () => <Page label="account" title="profile" />
export const NotFound = () => <Page label="404" title="not found" />

export function Course() {
  const { id } = useParams()
  return <Page label={`course ${id}`} title="course" />
}
