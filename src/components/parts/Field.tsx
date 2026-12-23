import type { InputHTMLAttributes } from 'react';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; help?: string; problem?: string | null };

/** The label stands in the field and moves up when somebody writes. */
export function Field({ id, label, help, problem, ...rest }: FieldProps) {
  return (
    <div className="f">
      <input id={id} name={id} placeholder=" " aria-invalid={problem ? true : undefined} aria-describedby={problem || help ? `${id}-says` : undefined} {...rest} />
      <label htmlFor={id}>{label}</label>
      {problem ? <p className="f-problem" id={`${id}-says`} role="alert">{problem}</p> : help && <small id={`${id}-says`}>{help}</small>}
    </div>
  );
}
