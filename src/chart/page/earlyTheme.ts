/**
 * Runs inline in the web page's head, before anything is painted. The page's
 * colour scheme has to match the host's from the first frame: an iframe whose
 * scheme differs from its host's is painted over an opaque, white canvas until
 * the chart bundle would apply the theme.
 */
import { applyHostTheme } from '../../theme';
import { fragmentTheme } from './fragmentTheme';

applyHostTheme(fragmentTheme());
