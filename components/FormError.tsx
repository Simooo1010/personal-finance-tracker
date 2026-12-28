/** Failed write, next to the control that caused it. Announced by screen readers. */
export default function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-3xl bg-expense/10 px-4 py-3 text-xs text-expense">
      {message}
    </p>
  )
}
