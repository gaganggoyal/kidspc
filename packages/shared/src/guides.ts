/**
 * The "how do I actually use this" walkthrough.
 *
 * Held as data so one list drives three things that otherwise drift apart: the
 * section on the home page, the shot list for whoever records the videos, and
 * the order the steps are demonstrated in.
 *
 * `video` is optional and absent to begin with. A step with no video renders as
 * its written steps, which is the accessible version anyway -- so the page is
 * complete before a camera is involved, and dropping an MP4 into
 * apps/web/public/guide/ plus one filename here upgrades it in place.
 *
 * Self-hosted files rather than a YouTube embed, for three reasons that all
 * point the same way: the site's Content-Security-Policy allows no third-party
 * frames, an embed would carry tracking into a page that promises none, and a
 * service for children should not put a recommendation feed one click from a
 * parent's setup screen.
 */
export interface GuideStep {
  id: string;
  title: string;
  /** One sentence for the card. */
  summary: string;
  /** The written walkthrough. Always present; the video never replaces it. */
  steps: readonly string[];
  /** Roughly how long this takes a parent, in seconds. Used in the shot list. */
  seconds: number;
  /** Filename under /guide/, once recorded. */
  video?: string;
  /** Poster frame, shown before playback and if the video fails to load. */
  poster?: string;
  /** WebVTT captions. A video without them is unusable with the sound off. */
  captions?: string;
}

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    id: 'register',
    title: 'Create your parent account',
    summary: 'Your name and email address. A 6-digit code proves the address is yours.',
    seconds: 60,
    steps: [
      'Choose “Open a parent account” under Try Parent Controls (Demo).',
      'Enter your name and your email address. That is all we ask.',
      'Type the 6-digit code from the email we send — or press the button in it.',
      'Choose a password if you like. Or skip it, and sign in with an emailed code each time.',
    ],
  },
  {
    id: 'child',
    title: 'Preview a child profile',
    summary: 'Real profiles are paused until parent verification is available.',
    seconds: 75,
    steps: [
      'Today, use the fictional Sample Household Preview. Keep real child details private.',
      'After verification opens, a parent will be able to choose a display name and avatar.',
      'Birth month and year will help match activities to their age.',
      'A four-digit code will let them choose their profile on the TV.',
    ],
  },
  {
    id: 'limits',
    title: 'Set the limits',
    summary: 'Minutes a day, hours of the day, and which activities they can open.',
    seconds: 90,
    steps: [
      'Once profiles are available, unlock parent settings with a password or email code and choose the child.',
      'Set minutes per day, and a weekly cap if you want one.',
      'Add a time window — an after-school hour on weekdays, longer at the weekend.',
      'Tick the activities they may open. The defaults already suit their age.',
    ],
  },
  {
    id: 'tv',
    title: 'Open it on the TV',
    summary:
      'Sign in once on the television, with a code from your phone. After that they only type four digits.',
    seconds: 90,
    steps: [
      'Open the browser on your TV — Silk on Fire TV, Internet on Samsung, Web Browser on LG — or plug a laptop into the TV.',
      'Go to kidspc.online and choose Parent sign in, then "Email me a code instead". Type the 6 digits from your phone — no long password on a remote.',
      "Add it to the TV's home screen so it opens like an app.",
      'Hand over the remote. Your child picks their face, types their code, and moves with the arrows and OK.',
    ],
  },
  {
    id: 'fix',
    title: 'Put things right',
    summary: 'Forgotten code, wrong limits, or a session that needs to end now.',
    seconds: 60,
    steps: [
      'Once profiles are available, unlock parent settings with a password or email code and choose the child.',
      'Reset the limits, set a new code, clear the scores, or stop the session — each on its own.',
      'Resetting a forgotten code does not touch anything else they have done.',
    ],
  },
];

/** Steps that have a recorded video. Empty until the files exist. */
export function recordedGuides(): GuideStep[] {
  return GUIDE_STEPS.filter((step) => Boolean(step.video));
}
