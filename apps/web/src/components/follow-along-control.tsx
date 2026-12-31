import Icon from '@/components/icons';
import { useLocale } from '@/hooks/use-locale';
import { cn } from '@/utils/cn';

export default function FollowAlongControl({
  active,
  disabled,
  onToggle,
}: {
  active: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  const { t } = useLocale();
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={active}
      aria-label={t.followAlong.toggle}
      title={t.followAlong.toggle}
      className={cn(
        'press flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-line active:bg-line',
        active ? 'text-ink' : 'text-muted',
        disabled && 'cursor-not-allowed opacity-40',
      )}
    >
      <Icon name="article" size={20} weight={active ? 'fill' : 'regular'} />
    </button>
  );
}
