/** Site-relative link that respects the base path (/abhinav-profile/ or /abhinav-profile/dev/). */
export function href(path = ''): string {
  return import.meta.env.BASE_URL.replace(/\/?$/, '/') + path.replace(/^\//, '');
}
