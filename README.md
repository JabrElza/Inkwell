# Inkwell

An online library where people write stories, share them, and give each other feedback.

![The story feed](docs/images/feed.png)

## What you can do

- Write stories chapter by chapter, with cover images and photos
- Read, rate, bookmark, and comment on other people's stories
- Highlight a passage and leave a note on it
- Upload audio for a chapter so people can listen
- Write with other people on the same story
- Message one person or a group
- Follow authors and see their new stories
- Look up a word without leaving the page
- See stats on who's reading your work

## How it's built

- **Frontend:** React, Vite, and Tailwind CSS
- **Backend:** PHP
- **Database:** MySQL

The React app calls the PHP files in `backend/`, and those talk to the database.

## Keeping accounts safe

- Passwords are hashed and never stored as plain text.
- The database only keeps a hash of each login session, so a leaked database wouldn't let anyone log in as you.
- Every request that changes something needs a CSRF token. This stops another website from doing things on your account while you're logged in.
- Story text gets cleaned before it's saved, so nobody can hide a script in a story.
- Database queries use prepared statements to block SQL injection.

## My part

This was a team of five. I worked on both the frontend and the backend:

- CSRF protection for requests that change data
- Direct messages, including suggestions while you type a username
- Comments and passage notes
- Profiles and profile pictures
- Reporting a story
- Chapter audio and the dictionary lookup
- The first React setup

## Run it

You only need [Docker](https://www.docker.com/).

```bash
docker compose up -d --build
```

Give it a minute the first time, then open **http://localhost:8080** and create an account. The app starts empty, so click **Write** to add the first story.

![Reading a story](docs/images/story.png)

To stop it:

```bash
docker compose down
```

Your stories stay saved. To wipe everything and start over, use `docker compose down -v`.

**Good to know**

- Password reset emails won't send on your own computer, since there's no mail server.
- The dictionary is optional. To turn it on, get a free key from [dictionaryapi.com](https://dictionaryapi.com/), put it in `backend/dictionaryKey.local.php` like this, and run the start command again:

```php
<?php
return 'your_key';
```

## Look at the database

Open **http://localhost:8081** for phpMyAdmin and sign in with `inkwell` / `local-only-password`. You can browse and edit every table there.

If you like the terminal better:

```bash
docker compose exec db mysql -u inkwell -plocal-only-password inkwell
```

The starting tables are in `database/schema.sql`. That file only runs the first time, so if you edit it, run `docker compose down -v` to start fresh. That deletes everything you added.

## Change the code

With Docker running, start the frontend by itself to see your changes right away:

```bash
cd react-app
npm install
npm run dev
```

Run the frontend tests with `npm test`.
