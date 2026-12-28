/** The soft shapes of the login page, also used behind the app. Decoration only. */
export default function Waves() {
  return (
    <div className="waves" aria-hidden="true">
      <svg className="wave-top" viewBox="0 0 544 360">
        <path d="M0 0C20 110 90 190 190 210S330 330 544 360V0Z" />
        <path d="M100 0C110 90 170 150 260 160S390 280 544 300V0Z" />
      </svg>
      <svg className="wave-bottom" viewBox="0 0 560 490">
        <path d="M0 0C90 10 140 70 170 140S260 260 350 258S520 360 560 490H0Z" />
        <path d="M0 150C80 140 150 190 190 250S330 330 380 380S440 450 450 490H0Z" />
      </svg>
    </div>
  );
}
