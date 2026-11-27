import type { Suggestions } from '../types/suggestions'
import { apiFetch } from './client'

export const fetchSuggestions = () => apiFetch<Suggestions>('/api/suggestions')
