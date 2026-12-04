import { SearchTrigger } from "@/components/shell/search-trigger";

/**
 * Page title row. On desktop the search pill sits first among the actions (as in the reference), and the shell's
 * bell/help cluster sits at the right end of this same row (absolutely positioned by the layout), so the row
 * reserves room for it. The shell shows its own search pill on phones only.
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
    <div className="mb-5" data-page-header="">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3 md:pr-[96px] lg:flex-nowrap">
        {/* Sized by its content first, so on narrow screens the actions wrap below instead of cutting the title. Long titles get two lines. */}
        <div className="flex min-w-0 flex-[1_1_auto] items-center gap-3">
          {leading}
          <h1 title={title} className="line-clamp-2 min-w-0 break-words text-[30px] font-[560] leading-tight tracking-[-0.025em]">{title}</h1>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
          <SearchTrigger className="hidden md:flex" wideAt="xl" />
          {actions}
        </div>
      </div>
      {description && <p className="mt-1 max-w-3xl text-[13px] text-muted-foreground">{description}</p>}
    </div>
  );
}
