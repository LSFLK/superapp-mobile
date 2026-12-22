import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n, { LANGUAGES, LANGUAGE_STORAGE_KEY, toLanguageCode } from '../../../lib/i18n';
import { muiLocales } from '../../../lib/muiLocales';
import { createAppTheme } from '../../../theme';
import LanguageSwitcher from '../../common/LanguageSwitcher';
import en from '../../../locales/en.json';
import si from '../../../locales/si.json';
import ta from '../../../locales/ta.json';

const flatten = (node: object, prefix = ''): Record<string, string> =>
  Object.entries(node).reduce<Record<string, string>>(
    (all, [key, value]) =>
      typeof value === 'string'
        ? { ...all, [prefix + key]: value }
        : { ...all, ...flatten(value, `${prefix}${key}.`) },
    {},
  );

const placeholders = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();

const detectWith = (browserLanguages: string[]) => {
  jest.spyOn(window.navigator, 'languages', 'get').mockReturnValue(browserLanguages);
  return i18n.changeLanguage();
};

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('en');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('locale files', () => {
  const source = flatten(en);

  it.each([
    ['si', flatten(si)],
    ['ta', flatten(ta)],
  ])('%s has the same keys and placeholders as en', (_code, translated) => {
    expect(Object.keys(translated).sort()).toEqual(Object.keys(source).sort());
    for (const [key, text] of Object.entries(translated)) {
      expect(text.trim()).not.toBe('');
      expect([key, placeholders(text)]).toEqual([key, placeholders(source[key])]);
    }
  });
});

describe('language detection', () => {
  it('uses the browser language when it is supported', async () => {
    await detectWith(['ta-LK', 'en-US']);
    expect(i18n.resolvedLanguage).toBe('ta');
    expect(document.documentElement.lang).toBe('ta');
  });

  it('falls back to English for other browser languages', async () => {
    await detectWith(['fr-FR']);
    expect(toLanguageCode(i18n.resolvedLanguage)).toBe('en');
  });

  it('does not save a language the admin did not pick', async () => {
    await detectWith(['si-LK']);
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it('prefers the saved choice over the browser language', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'si');
    await detectWith(['ta-LK']);
    expect(i18n.resolvedLanguage).toBe('si');
  });

  it('ignores an unsupported saved value', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'xx');
    await detectWith(['ta-LK']);
    expect(i18n.resolvedLanguage).toBe('ta');
  });
});

describe('LanguageSwitcher', () => {
  it('translates the page and saves the choice', async () => {
    const user = userEvent.setup();
    render(<LanguageSwitcher />);

    await user.click(screen.getByRole('combobox', { name: 'Language' }));
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(LANGUAGES.map(({ label }) => label));
    await user.click(screen.getByRole('option', { name: 'සිංහල' }));

    expect(await screen.findByRole('combobox', { name: si.common.language })).toBeInTheDocument();
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('si');
    expect(document.documentElement.lang).toBe('si');
    expect(document.title).toBe(si.common.appName);
  });
});

describe('Material UI text', () => {
  it.each([
    ['en', undefined],
    ['si', 'වසන්න'],
    ['ta', 'மூடு'],
  ] as const)('is set for %s', (code, closeText) => {
    const theme = createAppTheme('light', muiLocales[code]);
    expect(theme.components?.MuiAlert?.defaultProps?.closeText).toBe(closeText);
    // The locale must not replace the portal's own styling
    expect(theme.components?.MuiAppBar?.styleOverrides).toBeDefined();
  });
});
