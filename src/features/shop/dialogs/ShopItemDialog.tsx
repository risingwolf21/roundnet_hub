import { DangerZone } from '@/components/DangerZone';
import { SegmentedControl } from '@/components/list/ListParts';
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
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { DialogProps, useDialogs } from '@/contexts/DialogsProvider';
import { FieldHint, FormSection, Stepper, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import {
  ShopFieldDraft,
  shopFileUrl,
  ShopGroup,
  ShopItem,
  ShopItemField,
  ShopRound,
} from '@/repository/ShopRepository';
import { useArchiveShopItem, useSaveShopItem } from '@/tanstack/shop';
import { parsePrice, splitValues } from '../shopForm';
import {
  Archive,
  ArchiveRestore,
  Boxes,
  FileText,
  ImageIcon,
  Layers,
  ListChecks,
  Plus,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

const FORM_ID = 'shop-item-form';
const MAX_IMAGES = 6;
const NAME_MAX = 80;

type FormField = {
  key: string;
  id?: string;
  label: string;
  kind: ShopItemField['kind'];
  required: boolean;
  maxLength: string;
  min: string;
  max: string;
  options: string;
  /** Surcharge per piece when filled, as typed ("3,00"); empty = none. */
  price: string;
};

const toFormField = (f: ShopItemField): FormField => ({
  key: f.id,
  id: f.id,
  label: f.label,
  kind: f.kind,
  required: f.required,
  maxLength: f.max_length?.toString() ?? '',
  min: f.min_value?.toString() ?? '',
  max: f.max_value?.toString() ?? '',
  options: f.options.join(', '),
  price: f.price_cents ? (f.price_cents / 100).toFixed(2).replace('.', ',') : '',
});

const parseWhole = (text: string) => (/^-?\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : null);

const toFieldDraft = (f: FormField): ShopFieldDraft => ({
  id: f.id,
  label: f.label.trim(),
  kind: f.kind,
  required: f.required,
  max_length: f.kind === 'text' || f.kind === 'code' ? Math.min(Math.max(parseWhole(f.maxLength) ?? 30, 1), 100) : null,
  min_value: f.kind === 'number' ? parseWhole(f.min) : null,
  max_value: f.kind === 'number' ? parseWhole(f.max) : null,
  options: f.kind === 'choice' ? splitValues(f.options) : [],
  price_cents: parsePrice(f.price) ?? 0,
});

/** A surcharge must be an amount up to 1,000 € (the database limit). */
const surchargeInvalid = (text: string) => text.trim() !== '' && !((parsePrice(text) ?? Infinity) <= 100000);

const fieldInvalid = (f: FormField) => {
  const d = toFieldDraft(f);
  return (
    !d.label ||
    surchargeInvalid(f.price) ||
    (f.kind === 'choice' && d.options.length === 0) ||
    (d.min_value !== null && d.max_value !== null && d.min_value > d.max_value)
  );
};

type FormImage = { key: string; url: string; stored?: ShopItem['images'][number]; file?: File };

type FormState = {
  group: string;
  name: string;
  description: string;
  price: string;
  hasVariants: boolean;
  axis1: string;
  values1: string;
  hasAxis2: boolean;
  axis2: string;
  values2: string;
  /** Stock per variant, keyed by `variantKey`; kept when values are renamed back. */
  stock: Record<string, number>;
  /** Own prices per value of the first axis (e.g. Longsleeve 42 €), as typed; empty = the item's price. */
  variantPricesOn: boolean;
  variantPrices: Record<string, string>;
  images: FormImage[];
  sizeChartOn: boolean;
  /** A newly picked size chart; the stored one stays while this is unset. */
  sizeChart?: File;
  /** Custom fields per piece. */
  fields: FormField[];
};

const variantKey = (value1: string, value2: string) => `${value1}\u0000${value2}`;

/** 4200 → "42,00", as typed into a price field. */
const formatPrice = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

const initialState = (item: ShopItem | undefined, groups: ShopGroup[], round?: ShopRound): FormState => {
  const unique = (values: string[]) => [...new Set(values)].filter(Boolean).join(', ');
  return {
    group: item?.group ?? round?.group ?? groups[0]?.group ?? '',
    name: item?.name ?? '',
    description: item?.description ?? '',
    price: item ? formatPrice(item.price_cents) : '',
    hasVariants: !!item?.axis1,
    axis1: item?.axis1 ?? '',
    values1: unique(item?.variants.map((v) => v.value1) ?? []),
    hasAxis2: !!item?.axis2,
    axis2: item?.axis2 ?? '',
    values2: unique(item?.variants.map((v) => v.value2) ?? []),
    stock: Object.fromEntries((item?.variants ?? []).map((v) => [variantKey(v.value1, v.value2), v.stock])),
    variantPricesOn: !!item?.variants.some((v) => v.price_cents !== null),
    variantPrices: Object.fromEntries(
      [...(item?.variants ?? [])]
        .reverse()
        .flatMap((v) => (v.price_cents !== null ? [[v.value1, formatPrice(v.price_cents)]] : []))
    ),
    images: (item?.images ?? []).map((x) => ({ key: x.id, url: x.url, stored: x })),
    sizeChartOn: !!item?.size_chart_path,
    fields: (item?.fields ?? []).map(toFormField),
  };
};

type Payload = { item?: ShopItem; groups: ShopGroup[]; round?: ShopRound };

/**
 * Creates or edits an item: basics, photos, size chart, variants, custom fields per piece, and stock
 * per variant (stock items only; items of a group order round have no stock).
 */
export const ShopItemDialog = ({ payload: { item, groups, round }, open, onClose }: DialogProps<Payload, string>) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const save = useSaveShopItem();
  const archive = useArchiveShopItem();
  const [state, setState] = useState<FormState>(() => initialState(item, groups, round));
  const isRound = !!(round ?? item?.round);
  const patchField = (key: string, changes: Partial<FormField>) =>
    patch({ fields: state.fields.map((f) => (f.key === key ? { ...f, ...changes } : f)) });
  const addField = () =>
    patch({
      fields: [
        ...state.fields,
        {
          key: crypto.randomUUID(),
          label: '',
          kind: 'text',
          required: true,
          maxLength: '15',
          min: '',
          max: '',
          options: '',
          price: '',
        },
      ],
    });
  const patch = (changes: Partial<FormState>) => setState((prev) => ({ ...prev, ...changes }));
  const [submitted, setSubmitted] = useState(false);
  const objectUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const values1 = state.hasVariants ? splitValues(state.values1) : [''];
  const values2 = state.hasVariants && state.hasAxis2 ? splitValues(state.values2) : [''];
  const pricesOn = state.hasVariants && state.variantPricesOn;
  // A renamed value (same count, same position) keeps its own price.
  const setValues1 = (text: string) => {
    const before = splitValues(state.values1);
    const after = splitValues(text);
    const variantPrices = { ...state.variantPrices };
    if (before.length === after.length) {
      before.forEach((old, i) => {
        if (old !== after[i] && variantPrices[old] !== undefined) variantPrices[after[i]] = variantPrices[old];
      });
    }
    patch({ values1: text, variantPrices });
  };
  const variantPrice = (value1: string) =>
    pricesOn && state.variantPrices[value1]?.trim() ? parsePrice(state.variantPrices[value1]) : null;
  const variantPriceInvalid = (value1: string) =>
    pricesOn && !!state.variantPrices[value1]?.trim() && parsePrice(state.variantPrices[value1]) === null;
  const variants = values1.flatMap((value1) =>
    values2.map((value2) => ({
      value1,
      value2,
      stock: state.stock[variantKey(value1, value2)] ?? 0,
      price_cents: variantPrice(value1),
    }))
  );
  const total = variants.reduce((sum, v) => sum + v.stock, 0);
  const setStock = (value1: string, value2: string, stock: number) =>
    patch({ stock: { ...state.stock, [variantKey(value1, value2)]: Math.min(Math.max(0, stock), 100000) } });

  const priceCents = parsePrice(state.price);
  const errors = {
    name: state.name.trim().length === 0,
    price: priceCents === null,
    axis1: state.hasVariants && state.axis1.trim().length === 0,
    values1: state.hasVariants && values1.length === 0,
    axis2: state.hasVariants && state.hasAxis2 && state.axis2.trim().length === 0,
    values2: state.hasVariants && state.hasAxis2 && values2.length === 0,
    sizeChart: state.sizeChartOn && !state.sizeChart && !item?.size_chart_path,
    fields: state.fields.some(fieldInvalid),
    variantPrices: values1.some(variantPriceInvalid),
  };
  const show = (key: keyof typeof errors) => submitted && errors[key];

  const addImages = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const room = MAX_IMAGES - state.images.length;
    if (files.length > room) toast.info(t('shop.form.tooManyImages', { max: MAX_IMAGES }));
    const added = files.slice(0, room).map((file) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.push(url);
      return { key: url, url, file };
    });
    patch({ images: [...state.images, ...added] });
  };

  const pickSizeChart = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) patch({ sizeChart: file });
  };

  // undefined = unchanged, null = removed, File = new.
  const sizeChartChange = !state.sizeChartOn ? (item?.size_chart_path ? null : undefined) : state.sizeChart;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (save.isPending) return;
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || priceCents === null) return;
    try {
      const id = await save.mutateAsync({
        item,
        draft: {
          group: state.group,
          name: state.name.trim(),
          description: state.description.trim(),
          price_cents: priceCents,
          axis1: state.hasVariants ? state.axis1.trim() : null,
          axis2: state.hasVariants && state.hasAxis2 ? state.axis2.trim() : null,
          round: round?.id ?? item?.round ?? null,
          variants,
          fields: state.fields.map(toFieldDraft),
        },
        files: {
          kept: state.images.flatMap((x) => (x.stored ? [x.stored] : [])),
          added: state.images.flatMap((x) => (x.file ? [x.file] : [])),
          sizeChart: sizeChartChange,
        },
      });
      toast.success(item ? t('shop.form.saved') : t('shop.form.created'));
      onClose(id);
    } catch {
      // The mutation cache shows the error toast; the form stays open.
    }
  };

  const handleArchive = async () => {
    if (!item) return;
    if (
      !item.archived_at &&
      !(await dialogs.confirm(t('shop.form.archiveConfirm'), {
        message: t('shop.form.archiveDescription'),
        okText: t('shop.form.archive'),
      }))
    )
      return;
    await archive.mutateAsync({ id: item.id, archived: !item.archived_at });
    toast.success(item.archived_at ? t('shop.form.restored') : t('shop.form.archived'));
    onClose(item.id);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-[min(92dvh,52rem)] md:w-[min(calc(100%-3rem),40rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{item ? t('shop.form.titleEdit') : t('shop.form.titleCreate')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="bg-muted/30 p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 p-3 pb-6">
            <FormSection icon={Type} title={t('shop.form.basics')}>
              {!item && !isRound && groups.length > 1 && (
                <Field className="gap-1.5">
                  <FieldLabel>{t('shop.form.group')}</FieldLabel>
                  <SegmentedControl
                    ariaLabel={t('shop.form.group')}
                    value={state.group}
                    onChange={(group) => patch({ group })}
                    options={groups.map((g) => ({ value: g.group, label: g.name }))}
                  />
                </Field>
              )}
              <Field className="gap-1.5" data-invalid={show('name')}>
                <FieldLabel htmlFor="shop-item-name">{t('shop.form.name')}</FieldLabel>
                <Input
                  id="shop-item-name"
                  placeholder={t('shop.form.namePlaceholder')}
                  maxLength={NAME_MAX}
                  aria-invalid={show('name')}
                  value={state.name}
                  onChange={(e) => patch({ name: e.target.value })}
                />
                {show('name') && <FieldHint error>{t('shop.form.nameRequired')}</FieldHint>}
              </Field>
              <Field className="gap-1.5">
                <FieldLabel htmlFor="shop-item-description">{t('shop.form.description')}</FieldLabel>
                <Textarea
                  id="shop-item-description"
                  placeholder={t('shop.form.descriptionPlaceholder')}
                  maxLength={2000}
                  value={state.description}
                  onChange={(e) => patch({ description: e.target.value })}
                />
              </Field>
              <Field className="gap-1.5" data-invalid={show('price')}>
                <FieldLabel htmlFor="shop-item-price">{t('shop.form.price')}</FieldLabel>
                <div className="relative">
                  <Input
                    id="shop-item-price"
                    inputMode="decimal"
                    placeholder="35,00"
                    className="pr-8"
                    aria-invalid={show('price')}
                    value={state.price}
                    onChange={(e) => patch({ price: e.target.value })}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                    €
                  </span>
                </div>
                {show('price') && <FieldHint error>{t('shop.form.priceInvalid')}</FieldHint>}
              </Field>
            </FormSection>

            <FormSection
              icon={ImageIcon}
              title={t('shop.form.photos', { count: state.images.length, max: MAX_IMAGES })}
            >
              <div className="flex flex-wrap gap-2">
                {state.images.map((image, i) => (
                  <div key={image.key} className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <img
                      src={image.url}
                      alt={t('shop.form.photoAlt', { index: i + 1 })}
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      className="absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
                      aria-label={t('shop.form.removePhoto', { index: i + 1 })}
                      onClick={() => patch({ images: state.images.filter((x) => x.key !== image.key) })}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                {state.images.length < MAX_IMAGES && (
                  <label className="flex size-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed bg-muted/40 text-[11px] font-semibold focus-within:ring-2 focus-within:ring-ring">
                    <Plus className="size-4" />
                    {t('shop.form.addPhoto')}
                    <input
                      id="shop-item-photos"
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={addImages}
                    />
                  </label>
                )}
              </div>
              <FieldHint>{t('shop.form.photosHint')}</FieldHint>
              <ToggleRow
                id="shop-item-size-chart"
                title={t('shop.form.sizeChart')}
                description={t('shop.form.sizeChartHint')}
                checked={state.sizeChartOn}
                onCheckedChange={(sizeChartOn) => patch({ sizeChartOn })}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {state.sizeChart ? (
                    <span className="flex min-w-0 items-center gap-2 text-sm">
                      <FileText className="size-4 shrink-0" />
                      <span className="truncate">{state.sizeChart.name}</span>
                    </span>
                  ) : (
                    item?.size_chart_path && (
                      <a
                        href={shopFileUrl(item.size_chart_path)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 text-sm underline"
                      >
                        <FileText className="size-4" />
                        {t('shop.item.sizeChart')}
                      </a>
                    )
                  )}
                  <label
                    className={cn(
                      'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring',
                      show('sizeChart') && 'border-destructive'
                    )}
                  >
                    <Plus className="size-4" />
                    {state.sizeChart || item?.size_chart_path
                      ? t('shop.form.replaceSizeChart')
                      : t('shop.form.uploadSizeChart')}
                    <input
                      id="shop-item-size-chart-file"
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      onChange={pickSizeChart}
                    />
                  </label>
                </div>
                {show('sizeChart') && <FieldHint error>{t('shop.form.sizeChartRequired')}</FieldHint>}
              </ToggleRow>
            </FormSection>

            <FormSection icon={Layers} title={t('shop.form.variants')}>
              <ToggleRow
                id="shop-item-variants"
                title={t('shop.form.hasVariants')}
                description={t('shop.form.hasVariantsHint')}
                checked={state.hasVariants}
                onCheckedChange={(checked) =>
                  patch(
                    checked && !state.axis1
                      ? { hasVariants: true, axis1: t('shop.form.defaultAxis1'), values1: 'S, M, L, XL' }
                      : { hasVariants: checked }
                  )
                }
              >
                <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
                  <Field className="gap-1.5" data-invalid={show('axis1')}>
                    <FieldLabel htmlFor="shop-item-axis1">{t('shop.form.axisName')}</FieldLabel>
                    <Input
                      id="shop-item-axis1"
                      maxLength={30}
                      aria-invalid={show('axis1')}
                      value={state.axis1}
                      onChange={(e) => patch({ axis1: e.target.value })}
                    />
                  </Field>
                  <Field className="gap-1.5" data-invalid={show('values1')}>
                    <FieldLabel htmlFor="shop-item-values1">{t('shop.form.axisValues')}</FieldLabel>
                    <Input
                      id="shop-item-values1"
                      aria-invalid={show('values1')}
                      value={state.values1}
                      onChange={(e) => setValues1(e.target.value)}
                    />
                  </Field>
                </div>
                {(show('axis1') || show('values1')) && <FieldHint error>{t('shop.form.axisRequired')}</FieldHint>}
                <FieldHint>{t('shop.form.axisValuesHint')}</FieldHint>
                <ToggleRow
                  id="shop-item-axis2"
                  title={t('shop.form.hasAxis2')}
                  description={t('shop.form.hasAxis2Hint')}
                  checked={state.hasAxis2}
                  onCheckedChange={(checked) =>
                    patch(
                      checked && !state.axis2
                        ? {
                            hasAxis2: true,
                            axis2: t('shop.form.defaultAxis2'),
                            values2: t('shop.form.defaultAxis2Values'),
                          }
                        : { hasAxis2: checked }
                    )
                  }
                >
                  <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
                    <Field className="gap-1.5" data-invalid={show('axis2')}>
                      <FieldLabel htmlFor="shop-item-axis2-name">{t('shop.form.axisName')}</FieldLabel>
                      <Input
                        id="shop-item-axis2-name"
                        maxLength={30}
                        aria-invalid={show('axis2')}
                        value={state.axis2}
                        onChange={(e) => patch({ axis2: e.target.value })}
                      />
                    </Field>
                    <Field className="gap-1.5" data-invalid={show('values2')}>
                      <FieldLabel htmlFor="shop-item-values2">{t('shop.form.axisValues')}</FieldLabel>
                      <Input
                        id="shop-item-values2"
                        aria-invalid={show('values2')}
                        value={state.values2}
                        onChange={(e) => patch({ values2: e.target.value })}
                      />
                    </Field>
                  </div>
                  {(show('axis2') || show('values2')) && <FieldHint error>{t('shop.form.axisRequired')}</FieldHint>}
                </ToggleRow>
                <ToggleRow
                  id="shop-item-variant-prices"
                  title={t('shop.form.variantPrices', { axis: state.axis1.trim() || t('shop.form.defaultAxis1') })}
                  description={t('shop.form.variantPricesHint')}
                  checked={state.variantPricesOn}
                  onCheckedChange={(variantPricesOn) => patch({ variantPricesOn })}
                >
                  {values1.map((value1, i) => (
                    <Field
                      key={value1}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2"
                      data-invalid={submitted && variantPriceInvalid(value1)}
                    >
                      <FieldLabel htmlFor={`shop-item-variant-price-${i}`} className="truncate">
                        {value1}
                      </FieldLabel>
                      <div className="relative">
                        <Input
                          id={`shop-item-variant-price-${i}`}
                          inputMode="decimal"
                          placeholder={state.price || '0,00'}
                          className="pr-8"
                          aria-invalid={submitted && variantPriceInvalid(value1)}
                          value={state.variantPrices[value1] ?? ''}
                          onChange={(e) =>
                            patch({ variantPrices: { ...state.variantPrices, [value1]: e.target.value } })
                          }
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                          €
                        </span>
                      </div>
                    </Field>
                  ))}
                  {show('variantPrices') && <FieldHint error>{t('shop.form.priceInvalid')}</FieldHint>}
                </ToggleRow>
              </ToggleRow>
            </FormSection>

            <FormSection icon={ListChecks} title={t('shop.form.fields')}>
              <FieldHint>{isRound ? t('shop.form.fieldsHint') : t('shop.form.fieldsHintStock')}</FieldHint>
              {state.fields.map((field, i) => {
                const invalid = submitted && fieldInvalid(field);
                const id = `shop-field-${i}`;
                return (
                  <div
                    key={field.key}
                    className={cn(
                      'flex flex-col gap-3 rounded-lg border bg-background p-3',
                      invalid && 'border-destructive'
                    )}
                  >
                    <div className="flex items-end gap-2">
                      <Field className="flex-1 gap-1.5" data-invalid={submitted && !field.label.trim()}>
                        <FieldLabel htmlFor={`${id}-label`}>{t('shop.form.fieldLabel')}</FieldLabel>
                        <Input
                          id={`${id}-label`}
                          maxLength={40}
                          placeholder={t('shop.form.fieldLabelPlaceholder')}
                          value={field.label}
                          onChange={(e) => patchField(field.key, { label: e.target.value })}
                        />
                      </Field>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('shop.form.removeField', { index: i + 1 })}
                        onClick={() => patch({ fields: state.fields.filter((f) => f.key !== field.key) })}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <SegmentedControl
                      ariaLabel={t('shop.form.fieldKind')}
                      value={field.kind}
                      onChange={(kind) => patchField(field.key, kind === 'code' ? { kind, maxLength: '2' } : { kind })}
                      options={(['text', 'number', 'choice', 'code'] as const).map((kind) => ({
                        value: kind,
                        label: t(`shop.form.fieldKinds.${kind}`),
                      }))}
                    />
                    {(field.kind === 'text' || field.kind === 'code') && (
                      <Field className="gap-1.5">
                        <FieldLabel htmlFor={`${id}-max-length`}>{t('shop.form.fieldMaxLength')}</FieldLabel>
                        <Input
                          id={`${id}-max-length`}
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={100}
                          value={field.maxLength}
                          onChange={(e) => patchField(field.key, { maxLength: e.target.value })}
                        />
                      </Field>
                    )}
                    {field.kind === 'number' && (
                      <div className="grid grid-cols-2 gap-2">
                        <Field className="gap-1.5">
                          <FieldLabel htmlFor={`${id}-min`}>{t('shop.form.fieldMin')}</FieldLabel>
                          <Input
                            id={`${id}-min`}
                            inputMode="numeric"
                            value={field.min}
                            onChange={(e) => patchField(field.key, { min: e.target.value })}
                          />
                        </Field>
                        <Field className="gap-1.5">
                          <FieldLabel htmlFor={`${id}-max`}>{t('shop.form.fieldMax')}</FieldLabel>
                          <Input
                            id={`${id}-max`}
                            inputMode="numeric"
                            value={field.max}
                            onChange={(e) => patchField(field.key, { max: e.target.value })}
                          />
                        </Field>
                      </div>
                    )}
                    {field.kind === 'choice' && (
                      <Field className="gap-1.5" data-invalid={submitted && splitValues(field.options).length === 0}>
                        <FieldLabel htmlFor={`${id}-options`}>{t('shop.form.fieldOptions')}</FieldLabel>
                        <Input
                          id={`${id}-options`}
                          placeholder={t('shop.form.fieldOptionsPlaceholder')}
                          value={field.options}
                          onChange={(e) => patchField(field.key, { options: e.target.value })}
                        />
                      </Field>
                    )}
                    <Field className="gap-1.5" data-invalid={submitted && surchargeInvalid(field.price)}>
                      <FieldLabel htmlFor={`${id}-price`}>{t('shop.form.fieldPrice')}</FieldLabel>
                      <div className="relative">
                        <Input
                          id={`${id}-price`}
                          inputMode="decimal"
                          placeholder="0,00"
                          className="pr-8"
                          value={field.price}
                          onChange={(e) => patchField(field.key, { price: e.target.value })}
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                          €
                        </span>
                      </div>
                      <FieldHint>{t('shop.form.fieldPriceHint')}</FieldHint>
                    </Field>
                    <ToggleRow
                      id={`${id}-required`}
                      title={t('shop.form.fieldRequired')}
                      checked={field.required}
                      onCheckedChange={(required) => patchField(field.key, { required })}
                    />
                    {invalid && <FieldHint error>{t('shop.form.fieldInvalid')}</FieldHint>}
                  </div>
                );
              })}
              <Button type="button" variant="outline" className="self-start" onClick={addField}>
                <Plus />
                {t('shop.form.addField')}
              </Button>
            </FormSection>

            {!isRound && (
              <FormSection icon={Boxes} title={t('shop.form.stock', { count: total })}>
                {!state.hasVariants ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium">{t('shop.form.pieces')}</span>
                    <Stepper
                      label={t('shop.form.pieces')}
                      value={variants[0].stock}
                      onChange={(value) => setStock('', '', value)}
                    />
                  </div>
                ) : variants.length === 0 ? (
                  <FieldHint>{t('shop.form.stockNeedsValues')}</FieldHint>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-separate border-spacing-1 text-sm">
                      {values2[0] !== '' && (
                        <thead>
                          <tr>
                            <th />
                            {values2.map((v2) => (
                              <th key={v2} scope="col" className="px-1 text-xs font-medium text-muted-foreground">
                                {v2}
                              </th>
                            ))}
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {values1.map((v1) => (
                          <tr key={v1}>
                            <th scope="row" className="pr-2 text-left font-medium">
                              {v1}
                            </th>
                            {values2.map((v2) => {
                              const stock = state.stock[variantKey(v1, v2)] ?? 0;
                              return (
                                <td key={v2}>
                                  <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    aria-label={t('shop.form.stockFor', {
                                      variant: [v1, v2].filter(Boolean).join(' · '),
                                    })}
                                    className={cn(
                                      'h-10 min-w-16 text-center',
                                      stock === 0 && 'border-destructive/60 bg-destructive/5'
                                    )}
                                    value={stock}
                                    onChange={(e) => setStock(v1, v2, Number.parseInt(e.target.value) || 0)}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <FieldHint>{t('shop.form.stockHint')}</FieldHint>
              </FormSection>
            )}

            {item &&
              (item.archived_at ? (
                <Button
                  type="button"
                  variant="outline"
                  className="self-start"
                  disabled={archive.isPending}
                  onClick={handleArchive}
                >
                  {archive.isPending ? <Spinner /> : <ArchiveRestore />}
                  {t('shop.form.restore')}
                </Button>
              ) : (
                <DangerZone
                  description={t('shop.form.archiveDescription')}
                  actionLabel={t('shop.form.archive')}
                  icon={<Archive />}
                  loading={archive.isPending}
                  onAction={handleArchive}
                />
              ))}
          </form>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} size="lg" className="w-full" disabled={save.isPending}>
            {save.isPending && <Spinner />}
            {item ? t('shop.form.save') : t('shop.form.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
