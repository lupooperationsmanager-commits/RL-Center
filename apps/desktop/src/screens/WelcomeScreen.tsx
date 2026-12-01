import { logoUrl } from '../branding'

export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <button className="welcome" type="button" onClick={onStart}>
      <span className="sparks" aria-hidden="true">
        {Array.from({ length: 16 }, (_, index) => (
          <i key={index} style={{ left: `${(index * 6.1) % 100}%`, animationDelay: `${index * 0.28}s` }} />
        ))}
      </span>
      <img src={logoUrl} alt="RL center" />
      <p className="press">PRESS ANYTHING TO START</p>
    </button>
  )
}
