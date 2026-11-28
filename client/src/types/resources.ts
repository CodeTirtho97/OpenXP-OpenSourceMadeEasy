export type ResourceKind = 'guide' | 'interactive' | 'book' | 'docs' | 'tool' | 'practice' | 'course'

export interface LearningResource {
  title: string
  url: string
  tag: string
  /** One line on what you get from it */
  blurb?: string
  kind?: ResourceKind
}

export interface Program {
  name: string
  url: string
  who: string
  window: string
  notes: string
}

export interface Template {
  id: 'ask-to-work' | 'pr-description' | 'follow-up' | string
  title: string
  when: string
  text: string
}

export interface Resources {
  learning: LearningResource[]
  programs: Program[]
  templates: Template[]
}

export interface DocsLink {
  kind: 'contributing' | 'readme' | 'docsFolder' | 'language' | 'tech'
  title: string
  url: string
  extra?: { title: string; url: string }[]
  note?: string
}
