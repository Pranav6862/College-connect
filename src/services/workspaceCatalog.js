/**
 * workspaceCatalog.js — one place to ask "which records is this screen showing?".
 *
 * The app runs in two modes:
 *   local prototype  sample data from data/mock.js and data/community.js
 *   connected        real rows already assembled by workspaceApi.fetchWorkspace()
 *
 * Screens call these helpers instead of checking `data.remote` themselves, so
 * adding a screen cannot accidentally mix sample records into a real workspace.
 */
import { projects, people } from "../data/mock";
import { communityPosts } from "../data/community";
export const allProjects = (data) =>
  data.remote ? data.catalog.projects : [...projects, ...data.requirements];
export const allPeople = (data) => (data.remote ? data.catalog.people : people);
export const campusActivity = (data) =>
  data.remote ? data.catalog.posts : communityPosts;
