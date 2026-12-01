import { logoUrl } from '../branding'

export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <button className="welcome" type="button" onClick={onStart}>
      <img src={logoUrl} alt="RL center" />
      <p className="press">PRESS ANYTHING TO START</p>
    </button>
  )
}
