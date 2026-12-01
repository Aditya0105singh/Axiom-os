/**
 * Page title row. On desktop the shell's search/bell/help cluster sits at the right end of this same row
 * (absolutely positioned by the layout), so the row reserves room for it and page actions sit just left of it.
 */
export function PageHeader({
  title,
  description,
  actions,
  leading,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  leading?: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3 md:pr-[360px]">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <h1 className="truncate text-[30px] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {description && <p className="mt-1 max-w-3xl text-[13px] text-muted-foreground">{description}</p>}
    </div>
  );
}
