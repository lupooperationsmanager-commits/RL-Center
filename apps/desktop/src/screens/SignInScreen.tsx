import { useEffect } from 'react'
import { ROLE_LABEL } from '@rl-center/domain'
import type { Career } from '../api'
import { logoUrl } from '../branding'

export function SignInScreen({ career, onEnter, onBack }: { career: Career; onEnter: () => void; onBack: () => void }) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onBack()
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        onEnter()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack, onEnter])

  return (
    <div className="stage">
      <div className="screen-pad" style={{ display: 'grid', placeItems: 'center' }}>
        <form
          className="form-column"
          onSubmit={(event) => {
            event.preventDefault()
            onEnter()
          }}
        >
          <img src={logoUrl} alt="" style={{ width: 220, height: 140, objectFit: 'contain' }} />
          <h2>Career computer</h2>
          <p className="field-label">Username</p>
          <p>{career.characterName}</p>
          <p className="money-note">
            {ROLE_LABEL[career.role]} · {career.teamName}
          </p>
          <p className="money-note">No passcode is set. Entering binds this session to {career.name}.</p>
          <button className="primary" type="submit" style={{ width: '100%', marginTop: 18 }}>
            Enter
          </button>
        </form>
      </div>
      <div className="back-hint">
        <kbd>ESC</kbd> Back <kbd>ENTER</kbd> Sign in
      </div>
    </div>
  )
}
