import type { MenuFocus } from '@rl-center/domain'
import { crlMarkUrl, logoUrl, rlcsMarkUrl } from '../branding'

export function MainMenuScreen({
  focus,
  saveCount,
  onChoose,
  onFocus,
}: {
  focus: MenuFocus
  saveCount: number
  onChoose: (action: 'create' | 'join' | 'editor' | 'setup' | 'exit') => void
  onFocus: (focus: MenuFocus) => void
}) {
  const cardSelected = (index: 0 | 1 | 2) => focus.zone === 'cards' && focus.index === index
  const toolSelected = (index: 0 | 1) => focus.zone === 'tools' && focus.index === index
  const saveLabel = saveCount === 1 ? '1 save on this machine' : `${saveCount} saves on this machine`
  return (
    <div className="stage">
      <div className="stage-main">
        <div className="brand-tab">
          <span>RL CENTER</span>
        </div>
        <div className="menu-row">
          <button
            type="button"
            className={cardSelected(0) ? 'menu-card is-selected' : 'menu-card'}
            onMouseEnter={() => onFocus({ zone: 'cards', index: 0 })}
            onClick={() => onChoose('create')}
          >
            <span>
              <strong>Create a New Career</strong>
              <span className="menu-detail">Pick a club and start a season</span>
            </span>
            <img src={logoUrl} alt="" />
          </button>
          <button
            type="button"
            className={cardSelected(1) ? 'menu-card is-selected' : 'menu-card'}
            onMouseEnter={() => onFocus({ zone: 'cards', index: 1 })}
            onClick={() => onChoose('join')}
          >
            <span>
              <strong>Join Saved Career</strong>
              <span className="menu-detail">{saveCount === 0 ? 'No saves on this machine' : saveLabel}</span>
            </span>
            <span className="menu-art save-count" aria-hidden="true">
              {saveCount}
            </span>
          </button>
          <button
            type="button"
            className={cardSelected(2) ? 'menu-card is-selected' : 'menu-card'}
            onMouseEnter={() => onFocus({ zone: 'cards', index: 2 })}
            onClick={() => onChoose('editor')}
          >
            <span>
              <strong>Career Editor</strong>
              <span className="menu-detail">Your clubs and players, for any save</span>
            </span>
            <span className="league-stack">
              <img src={rlcsMarkUrl} alt="" />
              <img src={crlMarkUrl} alt="" />
            </span>
          </button>
        </div>
      </div>
      <div className="tool-row">
        <button
          type="button"
          className={toolSelected(0) ? 'tool is-selected' : 'tool'}
          onMouseEnter={() => onFocus({ zone: 'tools', index: 0 })}
          onClick={() => onChoose('setup')}
        >
          Setup
        </button>
        <button
          type="button"
          className={toolSelected(1) ? 'tool is-selected' : 'tool'}
          onMouseEnter={() => onFocus({ zone: 'tools', index: 1 })}
          onClick={() => onChoose('exit')}
        >
          Exit
        </button>
      </div>
    </div>
  )
}
