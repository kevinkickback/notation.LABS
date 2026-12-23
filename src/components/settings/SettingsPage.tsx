import {
  GearSixIcon,
  InfoIcon,
  PaletteIcon,
  TextAaIcon,
} from '@phosphor-icons/react';
import { type RefObject, useId, useState } from 'react';
import { LibraryPageHeader } from '@/components/shared/LibraryPageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useIsMobile } from '@/hooks/useIsMobile';
import { AboutTab } from './AboutTab';
import { ColorCustomization } from './ColorCustomization';
import { GeneralSettings } from './GeneralSettings';
import { NotationSettings } from './NotationSettings';

const categories = [
  {
    id: 'general',
    label: 'General',
    Icon: GearSixIcon,
    Content: GeneralSettings,
  },
  {
    id: 'colors',
    label: 'Colors',
    Icon: PaletteIcon,
    Content: ColorCustomization,
  },
  {
    id: 'notation',
    label: 'Notation',
    Icon: TextAaIcon,
    Content: NotationSettings,
  },
  { id: 'about', label: 'About', Icon: InfoIcon, Content: AboutTab },
];

export function SettingsPage({
  titleRef,
}: {
  titleRef: RefObject<HTMLHeadingElement | null>;
}) {
  const titleId = useId();
  const isMobile = useIsMobile();
  const [category, setCategory] = useState('general');

  return (
    <section className="settings-page" aria-labelledby={titleId}>
      <LibraryPageHeader
        title="Settings"
        titleId={titleId}
        titleRef={titleRef}
      />
      <Tabs
        value={category}
        onValueChange={setCategory}
        orientation={isMobile ? 'horizontal' : 'vertical'}
        className="settings-layout"
        data-library-entries
      >
        <TabsList
          aria-label="Settings categories"
          className="settings-navigation"
        >
          {categories.map(({ id, label, Icon }) => (
            <TabsTrigger key={id} value={id}>
              <Icon size={18} aria-hidden="true" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {categories.map(({ id, label, Content }) => (
          <TabsContent key={id} value={id} className="settings-content">
            <h3 className="mb-5 text-xl font-semibold tracking-tight">
              {label}
            </h3>
            <Content />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
