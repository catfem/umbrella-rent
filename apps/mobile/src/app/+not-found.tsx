import { Redirect } from 'expo-router';

/** A link we don't know is still a good reason to show the umbrellas. */
export default function NotFound() {
  return <Redirect href="/" />;
}
