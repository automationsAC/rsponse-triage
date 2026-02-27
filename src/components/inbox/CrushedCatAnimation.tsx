import { useMemo } from "react";
import { Mail } from "lucide-react";

interface CrushedCatAnimationProps {
  unhandledCount: number;
}

export function CrushedCatAnimation({ unhandledCount }: CrushedCatAnimationProps) {
  // Determine animation stage based on unhandled count
  const stage = useMemo(() => {
    if (unhandledCount === 0) return 0;
    if (unhandledCount <= 5) return 1;
    if (unhandledCount <= 15) return 2;
    if (unhandledCount <= 30) return 3;
    return 4;
  }, [unhandledCount]);

  // Calculate cat squish based on stage
  const catSquish = useMemo(() => {
    switch (stage) {
      case 0: return { scaleY: 1, translateY: 0 };
      case 1: return { scaleY: 0.95, translateY: 2 };
      case 2: return { scaleY: 0.8, translateY: 8 };
      case 3: return { scaleY: 0.5, translateY: 20 };
      case 4: return { scaleY: 0.2, translateY: 35 };
    }
  }, [stage]);

  // Generate envelope positions
  const envelopes = useMemo(() => {
    const count = Math.min(unhandledCount, 12);
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: 30 + (i % 4) * 15 + Math.random() * 10 - 5,
      delay: i * 0.15,
      rotation: Math.random() * 30 - 15,
      size: 20 + Math.random() * 8,
    }));
  }, [unhandledCount]);

  // Get caption based on stage
  const caption = useMemo(() => {
    switch (stage) {
      case 0: return "All caught up! 🎉";
      case 1: return "Just a few to go...";
      case 2: return "Getting busy here! 😅";
      case 3: return "Help! So many emails! 😰";
      case 4: return "SOS! Buried in mail! 🆘";
    }
  }, [stage]);

  // Cat eye style based on stage
  const eyeStyle = useMemo(() => {
    switch (stage) {
      case 0: return "happy";
      case 1: return "worried";
      case 2: return "stressed";
      case 3: return "squished";
      case 4: return "buried";
    }
  }, [stage]);

  return (
    <div className="flex flex-col items-center text-muted-foreground p-8 pt-12">
      <div className="relative w-48 h-64">
        {/* Envelope pile */}
        <div className="absolute inset-0 flex items-end justify-center">
          {envelopes.map((envelope) => (
            <div
              key={envelope.id}
              className="absolute animate-envelope-fall"
              style={{
                left: `${envelope.left}%`,
                bottom: `${40 + (envelope.id % 3) * 15}%`,
                animationDelay: `${envelope.delay}s`,
                transform: `rotate(${envelope.rotation}deg)`,
                zIndex: 10 + envelope.id,
              }}
            >
              <Mail 
                className="text-primary drop-shadow-md" 
                size={envelope.size}
                style={{
                  filter: 'drop-shadow(2px 2px 2px hsl(var(--muted)))',
                }}
              />
            </div>
          ))}
        </div>

        {/* The Cat SVG */}
        <div 
          className="absolute bottom-0 left-1/2 -translate-x-1/2 transition-transform duration-500 ease-out"
          style={{
            transform: `translateX(-50%) scaleY(${catSquish.scaleY}) translateY(${catSquish.translateY}px)`,
            transformOrigin: 'bottom center',
          }}
        >
          <svg
            width="120"
            height="120"
            viewBox="0 0 120 120"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="transition-all duration-300"
          >
            {/* Cat ears */}
            <path
              d="M25 45 L35 15 L50 40 Z"
              className="fill-amber-400 dark:fill-amber-500"
            />
            <path
              d="M95 45 L85 15 L70 40 Z"
              className="fill-amber-400 dark:fill-amber-500"
            />
            {/* Inner ears */}
            <path
              d="M30 42 L37 22 L47 40 Z"
              className="fill-pink-300 dark:fill-pink-400"
            />
            <path
              d="M90 42 L83 22 L73 40 Z"
              className="fill-pink-300 dark:fill-pink-400"
            />

            {/* Cat head */}
            <ellipse
              cx="60"
              cy="65"
              rx="45"
              ry="40"
              className="fill-amber-400 dark:fill-amber-500"
            />

            {/* Cat body */}
            <ellipse
              cx="60"
              cy="105"
              rx="35"
              ry="20"
              className="fill-amber-400 dark:fill-amber-500"
            />

            {/* Eyes - change based on stage */}
            {eyeStyle === "happy" && (
              <>
                {/* Happy curved eyes */}
                <path
                  d="M35 55 Q42 48 49 55"
                  stroke="hsl(var(--foreground))"
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d="M71 55 Q78 48 85 55"
                  stroke="hsl(var(--foreground))"
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                />
              </>
            )}
            {eyeStyle === "worried" && (
              <>
                {/* Worried eyes - slightly open */}
                <ellipse cx="42" cy="55" rx="8" ry="10" className="fill-white" />
                <ellipse cx="78" cy="55" rx="8" ry="10" className="fill-white" />
                <ellipse cx="42" cy="57" rx="4" ry="5" className="fill-foreground" />
                <ellipse cx="78" cy="57" rx="4" ry="5" className="fill-foreground" />
                {/* Worried eyebrows */}
                <path d="M32 42 L52 48" stroke="hsl(var(--foreground))" strokeWidth="2" strokeLinecap="round" />
                <path d="M88 42 L68 48" stroke="hsl(var(--foreground))" strokeWidth="2" strokeLinecap="round" />
              </>
            )}
            {eyeStyle === "stressed" && (
              <>
                {/* Stressed big eyes */}
                <ellipse cx="42" cy="55" rx="10" ry="12" className="fill-white" />
                <ellipse cx="78" cy="55" rx="10" ry="12" className="fill-white" />
                <ellipse cx="44" cy="57" rx="5" ry="6" className="fill-foreground" />
                <ellipse cx="80" cy="57" rx="5" ry="6" className="fill-foreground" />
                {/* Sweat drops */}
                <ellipse cx="22" cy="50" rx="3" ry="5" className="fill-sky-400 animate-sweat-drop" />
                <ellipse cx="98" cy="52" rx="2" ry="4" className="fill-sky-400 animate-sweat-drop" style={{ animationDelay: '0.3s' }} />
              </>
            )}
            {(eyeStyle === "squished" || eyeStyle === "buried") && (
              <>
                {/* Squished/spiral eyes */}
                <text x="36" y="62" fontSize="16" className="fill-foreground">@</text>
                <text x="72" y="62" fontSize="16" className="fill-foreground">@</text>
                {/* Multiple sweat drops */}
                <ellipse cx="20" cy="48" rx="3" ry="6" className="fill-sky-400 animate-sweat-drop" />
                <ellipse cx="100" cy="50" rx="3" ry="6" className="fill-sky-400 animate-sweat-drop" style={{ animationDelay: '0.2s' }} />
                <ellipse cx="15" cy="58" rx="2" ry="4" className="fill-sky-400 animate-sweat-drop" style={{ animationDelay: '0.4s' }} />
              </>
            )}

            {/* Nose */}
            <ellipse
              cx="60"
              cy="70"
              rx="4"
              ry="3"
              className="fill-pink-400 dark:fill-pink-500"
            />

            {/* Mouth - changes based on stage */}
            {stage === 0 && (
              <path
                d="M50 78 Q60 88 70 78"
                stroke="hsl(var(--foreground))"
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
              />
            )}
            {stage === 1 && (
              <path
                d="M52 80 Q60 82 68 80"
                stroke="hsl(var(--foreground))"
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
              />
            )}
            {stage >= 2 && stage <= 3 && (
              <ellipse
                cx="60"
                cy="82"
                rx="8"
                ry="6"
                className="fill-foreground"
              />
            )}
            {stage === 4 && (
              <path
                d="M50 82 L70 82"
                stroke="hsl(var(--foreground))"
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}

            {/* Whiskers */}
            <g className="stroke-foreground" strokeWidth="1.5" strokeLinecap="round">
              <line x1="15" y1="65" x2="35" y2="68" />
              <line x1="15" y1="72" x2="35" y2="72" />
              <line x1="15" y1="79" x2="35" y2="76" />
              <line x1="85" y1="68" x2="105" y2="65" />
              <line x1="85" y1="72" x2="105" y2="72" />
              <line x1="85" y1="76" x2="105" y2="79" />
            </g>

            {/* Waving paw for happy state */}
            {stage === 0 && (
              <g className="animate-bounce-subtle origin-bottom">
                <ellipse cx="95" cy="95" rx="12" ry="8" className="fill-amber-400 dark:fill-amber-500" />
                <ellipse cx="100" cy="92" rx="3" ry="4" className="fill-amber-300 dark:fill-amber-400" />
              </g>
            )}
          </svg>
        </div>

        {/* Extra envelope pile overlay for buried state */}
        {stage === 4 && (
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-wrap justify-center gap-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <Mail 
                key={`overlay-${i}`}
                className="text-primary" 
                size={24 + i * 2}
                style={{
                  transform: `rotate(${(i - 3) * 15}deg)`,
                  filter: 'drop-shadow(1px 1px 2px hsl(var(--muted)))',
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Caption */}
      <p className="mt-6 text-lg font-medium text-center animate-fade-in">
        {caption}
      </p>
      
      {unhandledCount > 0 && (
        <p className="mt-2 text-sm text-muted-foreground animate-fade-in">
          {unhandledCount} {unhandledCount === 1 ? 'email' : 'emails'} waiting
        </p>
      )}

      <p className="mt-4 text-sm text-muted-foreground/60">
        Select a reply to view details
      </p>
    </div>
  );
}
