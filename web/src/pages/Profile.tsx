import { useEffect, useState } from 'react'

import { useAuth } from '../auth'
import type { components } from '../gen/api'
import { HeroFrame } from './HeroFrame'

type Me = components['schemas']['Me']
type Stats = components['schemas']['Stats']

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; me: Me; stats: Stats }

const XP_SEGMENTS = 20

export function Profile() {
  const { api, signOut } = useAuth()
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let active = true
    Promise.all([api.GET('/me'), api.GET('/me/stats')])
      .then(([me, stats]) => {
        if (!active) return
        setState(
          me.data && stats.data
            ? { status: 'ready', me: me.data, stats: stats.data }
            : { status: 'error' },
        )
      })
      .catch(() => {
        if (active) setState({ status: 'error' })
      })
    return () => {
      active = false
    }
  }, [api])

  return (
    <HeroFrame label="account" title="profile">
      {state.status === 'loading' && <p>$ loading</p>}
      {state.status === 'error' && <p className="fail">✗ fail: could not load your profile</p>}
      {state.status === 'ready' && <Details me={state.me} stats={state.stats} />}
      <p>
        <button type="button" className="lb-btn" onClick={signOut}>
          sign out
        </button>
      </p>
    </HeroFrame>
  )
}

function Details({ me, stats }: { me: Me; stats: Stats }) {
  const share = stats.xpForNextLevel > 0 ? stats.xpIntoLevel / stats.xpForNextLevel : 0
  const on = Math.min(XP_SEGMENTS, Math.round(share * XP_SEGMENTS))
  const { done, target } = stats.dailyGoal
  return (
    <>
      <p>{me.email}</p>
      <p className="profile-chips">
        <span className="lb-chip">{stats.xp} xp total</span>
        <span className="lb-chip lb-chip--streak">{stats.streakDays}-day streak</span>
      </p>
      <div className="lb-xp">
        <span className="lb-label">level {stats.level}</span>
        <div className="lb-xp__track" aria-hidden="true">
          {Array.from({ length: XP_SEGMENTS }, (_, i) => (
            <span key={i} className={i < on ? 'lb-xp__seg lb-xp__seg--on' : 'lb-xp__seg'} />
          ))}
        </div>
        <div className="lb-xp__meta">
          <span>
            {stats.xpIntoLevel} / {stats.xpForNextLevel} xp
          </span>
          <span>
            {done >= target ? '✓ ' : ''}daily goal {done} / {target} lessons
          </span>
        </div>
      </div>
    </>
  )
}
