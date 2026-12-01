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
        kicker: 'a little recap of your year',
        intro: 'your year of lifting, from your own liftbook backup.',
        stepsTitle: 'how',
        steps: [
            'open liftbook',
            'tap “back up” at the bottom of your lift list',
            'save it to files (or airdrop it to yourself)',
            'choose that file here'
        ],
        openApp: 'open liftbook',
        pick: 'choose your backup',
        drop: 'or drop the .liftbook file here',
        privacy: 'your backup never leaves this device. this page reads the file right here in your browser — nothing is uploaded, sent or saved anywhere.',
        demoLink: 'see a demo with made-up lifts',
        reading: 'reading…',

        demoBanner: 'demo — made-up lifts, not anyone’s real history',
        sharedBanner: 'a recap someone shared — these numbers came from their own backup',
        makeYours: 'make your own',

        errorUnreadable: 'that file couldn’t be read',
        errorUnreadableBody: 'it doesn’t look like a liftbook backup. in liftbook, tap “back up” and choose the file it saves.',
        errorNewer: 'that backup is from a newer liftbook',
        errorNewerBody: 'this page doesn’t know that backup format yet, so it won’t guess. check back soon.',
        errorTooBig: 'that file is too big to be a liftbook backup',
        errorLink: 'that recap link couldn’t be read',
        errorLinkBody: 'the link may be incomplete. you can make your own below.',
        tryAgain: 'try another file',

        emptyNoLifts: 'that backup has no lifts in it yet',
        emptyNoYear: 'no lifts from {year} in that backup',
        emptyNoYearBody: 'it has {count} from {first} to {last}. nothing made up here, so there’s no recap to show.',
        emptyNoYearNoDates: 'it has {count}, but none with a readable date.',

        statLifts: 'lifts',
        statSets: 'sets',
        statMovement: 'most logged',
        statMovementDetail: 'in {count}',
        statMonth: 'busiest month',
        statMonthDetail: '{count}',
        statFirst: 'first lift of the year',
        statHeaviest: 'heaviest set logged',
        statHeaviestNote: 'the biggest number in a weight column, as you wrote it',
        skippedNoDate: 'skipped {count} with no readable date.',
        exportedOn: 'from your backup saved {date}.',

        shareTitle: 'share it',
        shareStory: 'story · 1080×1920',
        sharePost: 'post · 1080×1350',
        shareButton: 'share',
        saveButton: 'save image',
        copyTitle: 'or paste this',
        copyButton: 'copy text',
        copyLinkButton: 'copy link',
        copyLinkNote: 'the link carries only these numbers, in the part of the url after #, which browsers never send to a server.',
        copied: 'copied',
        otherYears: 'other years in this backup:',
        startOver: 'start over',

        // {list} is built from the stats the file supports
        shareText: '{name}: {list}.',
        cardFooter: 'liftbookapp.com',
        getApp: 'get liftbook',
        getAppNote: 'liftbook is a simple lifting tracker. like a notebook — just better.'
    }
};
