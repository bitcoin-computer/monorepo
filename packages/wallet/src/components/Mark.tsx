/** Brand mark. Blue on light surfaces, white on dark. The PNG lockup has a black box. */
export function Mark({ className = 'size-6' }: { className?: string }) {
  return (
    <>
      <img src="/mark.svg" alt="" className={`${className} dark:hidden`} />
      <img src="/mark-on-dark.svg" alt="" className={`${className} hidden dark:block`} />
    </>
  )
}
