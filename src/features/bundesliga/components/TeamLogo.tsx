import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

/** A team's logo, or the first two letters of its name while there is none. */
export const TeamLogo = ({
  name,
  logoUrl,
  alt = '',
  className,
  letterClassName,
}: {
  name: string;
  logoUrl?: string | null;
  /** Empty by default, because the team's name stands next to the logo. */
  alt?: string;
  className: string;
  letterClassName?: string;
}) => (
  <Avatar className={className}>
    {logoUrl && <AvatarImage src={logoUrl} alt={alt} />}
    <AvatarFallback className={letterClassName}>{name.slice(0, 2)}</AvatarFallback>
  </Avatar>
);
