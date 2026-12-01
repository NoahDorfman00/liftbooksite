// The year-in-review page: its name, route and every line of on-page copy.
// Change things here — in-the-books.html and in-the-books.js read it all from this one
// object, so next year’s edition is a copy change.
//
// name: "{year}" is filled in with the recap's year, so next year's edition
// reads "2027 in the books" with no change here.
//
// year: null = taken from the backup — the latest year its lifts are dated
// in (never past today's year); today's year when it has no dated lifts.
// Set a number (e.g. 2026) to pin one year instead.
//
// route: the page is in-the-books.html (vercel.json has cleanUrls, so it's
// served at /in-the-books). If the route changes, rename the file to match
// and update `route` here; share links and copy use `route`.
window.YEAR_REVIEW = {
    name: '{year} in the books',
    route: '/in-the-books',
    year: null,
    appStoreCt: 'in-the-books',         // App Store campaign token: /get?ct=in-the-books

    copy: {
        intro: 'Your year of lifting, from the backup on your phone.',
        stepsTitle: 'How',
        steps: [
            { text: 'Open Liftbook', opensApp: true },   // a link into the app, on iPhone and iPad
            'Tap “Back up” at the bottom of your lift list',
            'Save it to Files (or AirDrop it to yourself)',
            'Choose that file here'
        ],
        pick: 'Choose your backup',
        drop: 'or drop the .liftbook file here',
        privacy: 'Your backup never leaves this device. This page reads the file right here in your browser. Nothing is uploaded, sent, or saved anywhere.',
        demoLink: 'See a demo with made-up lifts',
        reading: 'Reading…',

        demoBanner: 'Demo. Made-up lifts, not anyone’s real history',
        sharedBanner: 'A recap someone shared. These numbers came from their own backup',
        makeYours: 'Make your own',

        errorUnreadable: 'That file couldn’t be read',
        errorUnreadableBody: 'It doesn’t look like a Liftbook backup. In Liftbook, tap “Back up” and choose the file it saves.',
        errorNewer: 'That backup is from a newer Liftbook',
        errorNewerBody: 'This page doesn’t know that backup format yet, so it won’t guess. Check back soon.',
        errorTooBig: 'That file is too big to be a Liftbook backup',
        errorLink: 'That recap link couldn’t be read',
        errorLinkBody: 'The link may be incomplete. You can make your own below.',
        tryAgain: 'Try another file',

        emptyNoLifts: 'That backup has no lifts in it yet',
        emptyNoYear: 'No lifts from {year} in that backup',
        emptyNoYearBody: 'It has {count} from {first} to {last}. Nothing is made up here, so there’s no recap to show.',
        emptyNoYearNoDates: 'It has {count}, but none with a readable date.',

        statLifts: 'Lifts',
        statSets: 'Sets',
        statVolume: 'Volume',
        statVolumeNote: 'Weight × reps, added up',
        statVolumeMovement: 'Most volume',
        statVolumeMovementDetail: '{count} volume',
        statMovement: 'Most logged',
        statMovementDetail: 'In {count}',
        statMonth: 'Busiest month',
        statMonthDetail: '{count}',
        statFirst: 'First lift of the year',
        statWeeks: 'Weeks lifted',
        statWeeksDetail: '{count} in a row',
        statDay: 'Favorite day',
        statImproved: 'Most improved',
        statImprovedNote: 'Best top weight of your first 3 lifts with it → best since, as you wrote them',
        statPrs: 'PRs',
        statPrsNote: 'Times a top weight beat every earlier lift',
        statHeaviest: 'Heaviest set logged',
        statHeaviestNote: 'The biggest number in a weight column, as you wrote it',
        skippedNoDate: 'Skipped {count} with no readable date.',
        exportedOn: 'From your backup saved {date}.',
        // a backup saved before the year is over: the recap stops that day
        exportedPartial: '{year} so far: January 1 through {date}, when this backup was saved.',

        shareTitle: 'Share it',
        shareStory: 'Story · 1080×1920',
        sharePost: 'Post · 1080×1350',
        shareButton: 'Share',
        saveButton: 'Save image',
        copyLinkButton: 'Copy link',
        copied: 'Link copied. It carries only the stats shown here, movement names and first lift title included. Never your backup.',
        otherYears: 'Other years in this backup:',
        startOver: 'Start over',

        // the caption sent along with a shared card; {list} is built from the
        // stats the file supports
        shareText: '{name}: {list}.',
        shareMovement: 'most logged: {name}',
        shareMonth: 'busiest month: {name}',
        shareHeaviest: 'heaviest set: {set}',
        shareDemo: '[Demo] ',

        // on the cards; the "liftbook" wordmark stays lowercase, as on the app's own cards
        cardFooter: 'liftbookapp.com',
        cardDemo: 'Demo · made-up lifts',
        cardThrough: 'Through {date}',
        cardHeaviest: 'Heaviest set',
        cardVolume: '{count} volume',
        cardWeeks: '{count} weeks, {streak} in a row',
        cardPrs: '🔥 {count}',   // {count} is "1 PR" / "42 PRs"
        getApp: 'Get Liftbook',
        getAppNote: 'Liftbook is a simple lifting tracker. Like a notebook, just better.'
    }
};
