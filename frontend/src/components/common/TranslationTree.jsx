import { Children, cloneElement, isValidElement } from 'react';
import { useTranslation } from 'react-i18next';

const TRANSLATABLE_PROPS = ['alt', 'aria-label', 'label', 'placeholder', 'subtitle', 'title'];

function translateNode(node, t) {
  if (typeof node === 'string') {
    const trimmed = node.trim();
    if (!trimmed) return node;
    const start = node.indexOf(trimmed);
    const end = start + trimmed.length;
    return `${node.slice(0, start)}${t(trimmed, { defaultValue: trimmed })}${node.slice(end)}`;
  }

  if (Array.isArray(node)) {
    return Children.map(node, (child) => translateNode(child, t));
  }

  if (!isValidElement(node)) return node;

  const props = {};
  TRANSLATABLE_PROPS.forEach((prop) => {
    if (typeof node.props[prop] === 'string') {
      props[prop] = t(node.props[prop], { defaultValue: node.props[prop] });
    }
  });

  if (node.props.children !== undefined) {
    props.children = Children.map(node.props.children, (child) => translateNode(child, t));
  }

  return cloneElement(node, props);
}

export default function TranslationTree({ children }) {
  const { t, i18n } = useTranslation();
  const activeLang = i18n.resolvedLanguage || i18n.language || 'en';
  if (activeLang.startsWith('en')) {
    return children;
  }
  return translateNode(children, t);
}
