import Icon from '@/components/icons';
import { useFavorites } from '@/hooks/use-favorites';
import { useLocale } from '@/hooks/use-locale';
import { cn } from '@/utils/cn';

export default function FavoriteButton({
  reciterId,
  className,
}: {
  reciterId: number | string;
  className?: string;
}) {
  const { t } = useLocale();
  const { isFavorite, toggle } = useFavorites();
  const active = isFavorite(reciterId);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggle(reciterId);
      }}
      aria-pressed={active}
      aria-label={active ? t.sheets.removeFavorite : t.sheets.addFavorite}
      title={active ? t.sheets.removeFavorite : t.sheets.addFavorite}
      className={cn(
        'press inline-flex h-11 w-11 items-center justify-center rounded-full active:bg-line',
        className,
      )}
    >
      <Icon
        name="heart"
        size={20}
        weight={active ? 'fill' : 'regular'}
        className={cn('fav-heart', active && 'is-active', active ? 'text-ink' : 'text-muted')}
      />
    </button>
  );
}
