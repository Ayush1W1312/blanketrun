import { useId } from 'react';
import { cn } from './cn';
import { Field, fieldClass } from './Input';

/** options: [{ value, label, disabled? }] */
export default function Select({ label, hint, error, required, options = [], placeholder, className, id: idProp, ...props }) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required}>
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        className={cn(
          fieldClass,
          error ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-ice-500 focus:ring-ice-200',
          className,
        )}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
        ))}
      </select>
    </Field>
  );
}
