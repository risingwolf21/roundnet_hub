import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { DialogProps } from '@/contexts/DialogsProvider';
import { StartLevel } from '@/lib/startLevels';
import { formatDateToDatabase } from '@/utils';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v4 as uuid } from 'uuid';
import { StartLevelSelect } from '../StartLevelSelect';

/** Name and level of someone without an account. The guest is only saved together with the match. */
export const CreateGuestDialog = ({ open, onClose }: DialogProps<null, Player>) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [level, setLevel] = useState<StartLevel | null>(null);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="fullscreen">
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{t('games.report.createGuestPlayer')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-4 p-1">
            <Field>
              <FieldLabel htmlFor="name">{t('games.report.playerName')}</FieldLabel>
              <Input id="name" value={name} onChange={(event) => setName(event.target.value)} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="guest-level">{t('games.startLevel.label')}</FieldLabel>
              <StartLevelSelect id="guest-level" value={level} onChange={setLevel} />
              <FieldDescription>{t('games.startLevel.description')}</FieldDescription>
            </Field>
          </div>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button onClick={() => onClose(createGuest(name, level))}>{t('common.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const createGuest = (name: string, level: StartLevel | null): Player => ({
  player: uuid(),
  display_name: name,
  start_level: level,
  linked_user_id: null,
  created_at: formatDateToDatabase(new Date()),
  gender: 'm',
  hide_rating: false,
  matches_played: 0,
  pro_status: false,
  ranking_category: null,
  start_hub_index: null,
  rg_id: null,
  rg_link: null,
  rg_index: null,
  last_rg_index: null,
  rg_avatar_url: null,
  rg_fetch_error: null,
});
