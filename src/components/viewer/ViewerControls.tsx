import type { ReactNode } from 'react'

interface Props {
  focused: boolean
  onShuffle: () => void
  onCentre: () => void
  onClose: () => void
  onStep: (dir: 1 | -1) => void
}

const Icon = ({ children }: { children: ReactNode }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

function Button({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="ui-button" aria-label={label} onClick={onClick}>
      <Icon>{children}</Icon>
    </button>
  )
}

export default function ViewerControls({ focused, onShuffle, onCentre, onClose, onStep }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-3 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),12px)]">
      <header className="flex h-12 justify-end">
        {focused ? (
          <Button label="Close photo" onClick={onClose}>
            <path d="M6 6l12 12M18 6L6 18" />
          </Button>
        ) : (
          <>
            <Button label="Shuffle photos" onClick={onShuffle}>
              <path d="M16 4h4v4M4 20L20 4M20 16v4h-4M14.5 14.5L20 20M4 4l5 5" />
            </Button>
            <Button label="Return to centre" onClick={onCentre}>
              <circle cx="12" cy="12" r="3" />
              <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
            </Button>
          </>
        )}
      </header>

      <footer className="flex h-12 justify-center gap-10">
        {focused && (
          <>
            <Button label="Previous photo" onClick={() => onStep(-1)}>
              <path d="M15 5l-7 7 7 7" />
            </Button>
            <Button label="Next photo" onClick={() => onStep(1)}>
              <path d="M9 5l7 7-7 7" />
            </Button>
          </>
        )}
      </footer>
    </div>
  )
}
