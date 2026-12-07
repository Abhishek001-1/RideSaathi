import type { InputHTMLAttributes } from "react";

/**
 * A phone box with "+91" in front, so an Indian number is typed as just its 10 digits.
 * Starting with "+" (another country) hides the prefix: the number is taken as typed.
 */
export function PhoneInput({ value, ...rest }: InputHTMLAttributes<HTMLInputElement> & { value: string }) {
  const indian = !value.trim().startsWith("+");
  return (
    <span className={`phone-input${indian ? " has-prefix" : ""}`}>
      {indian && (
        <span className="phone-prefix" aria-hidden="true">
          +91
        </span>
      )}
      <input value={value} inputMode="tel" maxLength={20} placeholder="98765 43210" {...rest} />
    </span>
  );
}
