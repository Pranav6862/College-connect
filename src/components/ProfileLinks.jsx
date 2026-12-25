/**
 * ProfileLinks.jsx — optional personal links on a student profile.
 *
 * Two exports:
 *   LinkEditor  the repeatable label/URL rows used while editing a profile
 *   LinkList    read-only list of links, shown on any profile view
 *
 * Links are optional. An empty editor renders one blank row, and a blank row is
 * dropped by the server, so a student who has nothing to share is never forced
 * to invent a URL. Labels are optional too: a bare URL displays its hostname.
 */
import React from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "@/components/ui/input";

const MAX_LINKS = 10;
const EMPTY = { label: "", url: "" };

/** The hostname of a URL, used when a link has no label. */
export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function LinkEditor({ value = [], onChange }) {
  // Always show at least one row so there is somewhere to type.
  const rows = value.length ? value : [EMPTY];

  const write = (index, patch) => {
    const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    onChange(next);
  };

  const remove = (index) => {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length ? next : [EMPTY]);
  };

  const add = () => {
    if (rows.length >= MAX_LINKS) return;
    onChange([...rows, { ...EMPTY }]);
  };

  return (
    <fieldset className="profile-links-editor">
      <legend>Links (optional)</legend>
      <p className="muted small">
        Your website, GitHub, LinkedIn or anything else you want people to see.
        Leave these blank if you would rather not share them.
      </p>
      {rows.map((row, index) => (
        <div className="link-row" key={index}>
          <label className="sr-only" htmlFor={`link-label-${index}`}>
            Label for link {index + 1}
          </label>
          <Input
            id={`link-label-${index}`}
            className="link-label-input"
            type="text"
            inputMode="text"
            placeholder="Label (e.g. GitHub)"
            maxLength={40}
            value={row.label}
            onChange={(event) => write(index, { label: event.target.value })}
          />
          <label className="sr-only" htmlFor={`link-url-${index}`}>
            URL for link {index + 1}
          </label>
          <Input
            id={`link-url-${index}`}
            className="link-url-input"
            type="url"
            inputMode="url"
            placeholder="https://example.com"
            maxLength={300}
            value={row.url}
            onChange={(event) => write(index, { url: event.target.value })}
          />
          <Button
            type="button"
             variant="ghost" className="icon-button"
            aria-label={`Remove link ${index + 1}`}
            onClick={() => remove(index)}
          >
            <X size={15} />
          </Button>
        </div>
      ))}
      <Button
        type="button"
         variant="secondary"
        onClick={add}
        disabled={rows.length >= MAX_LINKS}
      >
        <Plus size={15} /> Add another link
      </Button>
      {rows.length >= MAX_LINKS && (
        <p className="muted small">That is the maximum of {MAX_LINKS} links.</p>
      )}
    </fieldset>
  );
}

export function LinkList({ links = [] }) {
  const valid = links.filter((link) => link?.url);
  if (!valid.length) return null;
  return (
    <ul className="profile-link-list">
      {valid.map((link) => (
        <li key={link.url}>
          <a href={link.url} target="_blank" rel="noreferrer noopener">
            {link.label || hostOf(link.url)}
            <ExternalLink size={13} />
          </a>
        </li>
      ))}
    </ul>
  );
}
