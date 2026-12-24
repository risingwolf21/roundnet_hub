import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

type Props = {
  open: boolean;
  onCancel: () => void;
  title: string;
  search: string;
  onSearch: (search: string) => void;
  searchPlaceholder: string;
  footer?: ReactNode;
  children: ReactNode;
};

/** The full-screen frame of the user and the group picker: title, search field, list. */
export const PickerDialog = ({
  open,
  onCancel,
  title,
  search,
  onSearch,
  searchPlaceholder,
  footer,
  children,
}: Props) => (
  <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
    <DialogContent variant="fullscreen">
      <DialogHeader variant="appbar">
        <DialogTitle className="flex-1">{title}</DialogTitle>
      </DialogHeader>

      <div className="shrink-0 border-b bg-background px-3 py-2">
        <InputGroup>
          <InputGroupInput
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="rounded-full"
          />
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
        </InputGroup>
      </div>

      <DialogBody className="gap-2 bg-muted/30 p-3 pb-safe-bottom">{children}</DialogBody>
      {footer}
    </DialogContent>
  </Dialog>
);
