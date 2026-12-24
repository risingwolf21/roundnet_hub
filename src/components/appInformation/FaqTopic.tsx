import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useTranslation } from 'react-i18next';
import { Topic } from './HelpParts';

const FAQ = ['push', 'missingEvent', 'cantAnswer', 'missingFeature', 'staleData', 'password', 'deleteAccount'];

/** Common questions with their answers. */
export const FaqTopic = () => {
  const { t } = useTranslation();
  return (
    <Topic id="faq">
      <Accordion className="-my-2">
        {FAQ.map((key) => (
          <AccordionItem key={key} value={key}>
            <AccordionTrigger className="text-sm">{t(`help.faq.${key}.title`)}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">{t(`help.faq.${key}.answer`)}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Topic>
  );
};
