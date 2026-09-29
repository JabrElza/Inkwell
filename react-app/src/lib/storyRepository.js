import storyCover from '../assets/story-cover.svg'
import pendingCover from '../assets/story-cover-pending.svg'
import placeholderCover from '../assets/story-cover-placeholder.svg'

// Card #40 demo data. Card #47 can replace these functions with PHP requests
// without changing the Feed or Story View components.
const stories = [
  {
    storyId: 1,
    storyTitle: 'The Hollow Crown',
    author: 'Ava Sinclair',
    description: 'A dethroned queen, a false king, and a war fought entirely in whispers.',
    genre: 'Fantasy',
    rating: 4.7,
    coverUrl: storyCover,
    chapters: [
      { chapterId: 101, chapterNum: 1, chapterTitle: 'The Last Morning' },
      { chapterId: 102, chapterNum: 2, chapterTitle: 'What the Mirror Kept' },
    ],
  },
  {
    storyId: 2,
    storyTitle: 'Meridian',
    author: 'Noah Vale',
    description: 'A cartographer follows a map that changes each time the sun sets.',
    genre: 'Science Fiction',
    rating: 4.3,
    coverUrl: placeholderCover,
    chapters: [
      { chapterId: 201, chapterNum: 1, chapterTitle: 'The Moving Line' },
    ],
  },
  {
    storyId: 3,
    storyTitle: 'A Story Yet to Begin',
    author: 'Inkwell Author',
    description: 'The first chapter is still being written.',
    genre: 'Literary Fiction',
    rating: null,
    coverUrl: pendingCover,
    chapters: [],
  },
]

const chapters = {
  101: {
    chapterId: 101,
    storyId: 1,
    chapterNum: 1,
    chapterTitle: 'The Last Morning',
    chapterBody: `<p>The morning they stripped Mira Vael of her crown, it rained.</p>
<p>She had expected silence — the theatrical hush of a court that had rehearsed its betrayal so well it performed it without applause. Instead, the rain drummed against the great windows in long, indifferent curtains, as though the sky had simply had somewhere better to be.</p>
<p>Lord Theron read the charges in a voice that had clearly been practised. Conspiracy. Regicide by proxy. The misuse of the Seventh Seal — a law so old that Mira had not known it still existed until the moment it was levelled at her.</p>
<p>Mira watched the councillors avoid her eyes. The room was full of people she had trusted with small truths and large ones, and none of them seemed willing to tell her which had been the greater mistake.</p>
<p>Outside, the bells began to ring. The sound travelled through the hall, measured and solemn, announcing a decision the city had not yet heard.</p>`,
  },
  102: {
    chapterId: 102,
    storyId: 1,
    chapterNum: 2,
    chapterTitle: 'What the Mirror Kept',
    chapterBody: `<p>Calla, her chancellor of eight years, stood with her hands clasped at the level of her waist. She was studying the middle distance. It was a diplomat's pose — the kind that meant: I see nothing, I hear nothing, and I will remember even less.</p>
<p>Sael, her general, had chosen a spot near the door. He was watching Mira, which was worse than not watching her. His expression was the one he wore after a battle he had won at a cost he had not yet calculated.</p>`,
  },
  201: {
    chapterId: 201,
    storyId: 2,
    chapterNum: 1,
    chapterTitle: 'The Moving Line',
    chapterBody: `<p>Every map in the observatory agreed on where the meridian should be. Every morning, the line on Noah's desk had moved.</p>
<p>At first he blamed the ink, then the paper, then the long hours spent watching the horizon. But on the seventh day, the road drawn beside the line moved too. Somewhere beyond the city, a place that should not exist was asking to be found.</p>`,
  },
}

export async function listFeedStories() {
  return stories
}

export async function getStory(storyId) {
  return stories.find((story) => story.storyId === Number(storyId)) ?? null
}

export async function getChapter(chapterId) {
  return chapters[chapterId] ?? null
}
