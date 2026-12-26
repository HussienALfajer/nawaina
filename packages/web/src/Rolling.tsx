type Props = {
  /** As it is written, for example `1,850`. */
  children: string;
};

/**
 * A number that changes while somebody looks: its digits turn like a meter, the last one first. It is
 * read out once, as the whole number. Never for what a captain sees while driving (skill `motion`).
 */
export const Rolling = ({ children }: Props) => {
  const letters = [...children];
  return (
    <span className="rolling" dir="ltr">
      <span className="rolling-read">{children}</span>
      {letters.map((letter, at) => {
        // From the end, so that a new digit in front moves none of the others.
        const place = letters.length - 1 - at;
        const isDigit = letter >= '0' && letter <= '9';
        return (
          // Its own width is the letter's, so that 150 does not read as 1 50.
          <span key={place} className="rolling-place" data-letter={letter} aria-hidden="true">
            {isDigit && <i style={{ '--digit': letter, '--place': place } as React.CSSProperties} />}
          </span>
        );
      })}
    </span>
  );
};
