import { t } from './index';

describe('t', () => {
  it('returns the Spanish label for each visible main navigation tab', () => {
    const expectedLabels = ['Mapa', 'Muro', 'Grabar', 'Perfil'];

    const actualLabels = [t('tabs.map'), t('tabs.feed'), t('tabs.record'), t('tabs.profile')];

    expect(actualLabels).toEqual(expectedLabels);
    expect(t('tabs.accessibility.record')).toBe('Pestaña para grabar actividad');
    expect(t('screens.record.title')).toBe('Grabar');
  });

  it('returns the application tagline from nested keys', () => {
    const key = 'app.tagline' as const;

    const result = t(key);

    expect(result).toBe('Conquista tu zona · Cada carrera suma territorio');
  });
});
