import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { DialogProps } from '@/contexts/DialogsProvider';
import { isAfter, isBefore } from 'date-fns';
import { Minus, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DayField } from './enterPoint/DayField';
import { ImageField, type PointImage } from './enterPoint/ImageField';

type EnterPointDialogProps = {
  dates: string[];
  maxEntriesPerWeek: number | null;
  maxEntriesPerDay: number | null;
  comments_enabled?: boolean;
  category_enabled?: boolean;
  category_options?: string[];
  start_date?: string | null;
  end_date?: string | null;
};

type EnterPointResult = {
  date: Date;
  count: number;
  image: PointImage | null;
  comment?: string;
  category?: string;
  category_options?: string[];
};

/** Enters my points for one day, with a comment, category and picture if the challenge allows them. */
const EnterPointDialog = ({
  payload: {
    dates,
    maxEntriesPerWeek,
    maxEntriesPerDay,
    comments_enabled = false,
    category_enabled = false,
    category_options = [],
    start_date = null,
    end_date = null,
  },
  open,
  onClose,
}: DialogProps<EnterPointDialogProps, EnterPointResult | null>) => {
  const { t } = useTranslation();
  const [date, setDate] = useState<Date>();
  const [image, setImage] = useState<PointImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [points, setPoints] = useState(1);
  const [comment, setComment] = useState<string>();
  const [category, setCategory] = useState<string>();

  const isDateRefused =
    !date ||
    (start_date !== null && isBefore(new Date(start_date), date)) ||
    (end_date !== null && isAfter(new Date(end_date), date));

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="drawer" className="flex flex-col gap-0">
        <DialogHeader className="p-4 pb-2 border-b text-left">
          <DialogTitle>{t('challenge.enterPoint.title')}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col overflow-y-auto p-4 gap-6 flex-1">
          <div className="flex">
            {maxEntriesPerDay !== null && maxEntriesPerDay > 1 ? (
              <PointsStepper points={points} max={maxEntriesPerDay} onChange={setPoints} />
            ) : (
              <div className="text-base">{t('challenge.enterPoint.singlePoint')}</div>
            )}
          </div>
          {comments_enabled && (
            <Field>
              <Input
                className="text-base"
                placeholder={t('challenge.enterPoint.commentPlaceholder')}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </Field>
          )}
          {category_enabled && category_options.length > 0 && (
            <CategoryField options={category_options} value={category} onChange={setCategory} />
          )}
          <DayField value={date} onChange={setDate} enteredAt={dates} maxEntriesPerWeek={maxEntriesPerWeek} />
          <ImageField image={image} onChange={setImage} onError={setError} />
          {error && (
            <Alert variant="error">
              <TriangleAlert />
              <AlertTitle>{t('challenge.enterPoint.errorTitle')}</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="p-4 border-t flex-shrink m-0">
          <Button
            className="w-full text-base"
            disabled={isDateRefused}
            onClick={() => date && onClose({ date, image, count: points, comment, category })}
          >
            {t('common.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const PointsStepper = ({
  points,
  max,
  onChange,
}: {
  points: number;
  max: number;
  onChange: (points: number) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-row w-full justify-between items-center">
      <div>
        <div className="text-base font-medium">{t('challenge.enterPoint.count')}</div>
        <div className="text-sm text-muted-foreground">{t('challenge.enterPoint.countDescription')}</div>
      </div>
      <div className="flex flex-row items-center gap-2">
        <Button variant="outline" size="icon" disabled={points <= 1} onClick={() => onChange(points - 1)}>
          <Minus className="h-4 w-4" />
        </Button>
        <span className="text-xl font-semibold w-8 text-center">{points}</span>
        <Button variant="outline" size="icon" disabled={points >= max} onClick={() => onChange(points + 1)}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

const CategoryField = ({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string | undefined;
  onChange: (category: string) => void;
}) => {
  const { t } = useTranslation();
  return (
    <Field>
      <Select modal={true} onValueChange={(picked) => picked && onChange(picked as string)}>
        <SelectTrigger>
          <SelectValue placeholder={t('costs.category')} className="text-base">
            {value}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="p-0 pointer-events-auto z-[100]">
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
};

export default EnterPointDialog;
