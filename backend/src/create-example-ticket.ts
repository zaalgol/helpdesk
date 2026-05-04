import 'dotenv/config'
import { prisma } from './lib/prisma'

const TICKETS = [
  {
    subject: 'Refund request for cancelled course',
    senderEmail: 'alex.jones@gmail.com',
    senderName: 'Alex Jones',
    category: 'REFUND_REQUEST' as const,
    status: 'OPEN' as const,
    body: 'I enrolled in the advanced Python course last week but had to cancel due to a scheduling conflict. Could you please process a refund? My order number is #ORD-8821.',
  },
  {
    subject: 'Video lectures not loading on mobile',
    senderEmail: 'maria.santos@outlook.com',
    senderName: 'Maria Santos',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'RESOLVED' as const,
    body: 'The video lectures in module 3 fail to load on my iPhone 14. I get a spinning loader that never ends. Everything works fine on my laptop. Please help.',
  },
  {
    subject: 'How do I get my certificate of completion?',
    senderEmail: 'john.doe@yahoo.com',
    senderName: null,
    category: 'GENERAL_QUESTION' as const,
    status: 'CLOSED' as const,
    body: 'I finished all the modules and passed the final quiz two days ago but have not received my certificate yet. Is it sent by email or do I download it somewhere?',
  },
  {
    subject: 'Cannot download course materials',
    senderEmail: 'priya.patel@gmail.com',
    senderName: 'Priya Patel',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'I am trying to download the PDF resources for the JavaScript course but the download button does nothing. I have tried Chrome and Firefox with the same result.',
  },
  {
    subject: 'Duplicate charge on my credit card',
    senderEmail: 'carlos.mendez@hotmail.com',
    senderName: 'Carlos Mendez',
    category: 'REFUND_REQUEST' as const,
    status: 'OPEN' as const,
    body: 'I was charged twice for my subscription this month. My card ending in 4821 shows two identical charges of $29.99 on the 3rd. Please refund the duplicate.',
  },
  {
    subject: 'Audio out of sync in module 5',
    senderEmail: 'sophie.turner@gmail.com',
    senderName: 'Sophie Turner',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'RESOLVED' as const,
    body: 'The audio in module 5 lectures is about 2 seconds behind the video. It makes it very hard to follow. Other modules are fine. Using Safari on Mac.',
  },
  {
    subject: 'How do I switch to a different course?',
    senderEmail: 'liam.otoole@icloud.com',
    senderName: 'Liam O\'Toole',
    category: 'GENERAL_QUESTION' as const,
    status: 'CLOSED' as const,
    body: 'I bought the React course but I think the Vue course suits me better. Is it possible to switch? Or do I need to purchase separately?',
  },
  {
    subject: 'Quiz answers not being saved',
    senderEmail: 'fatima.al-rashid@outlook.com',
    senderName: 'Fatima Al-Rashid',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'Every time I complete a quiz, my answers reset when I navigate away. My progress is not being saved at all. I have to redo the same quizzes every session.',
  },
  {
    subject: 'Request invoice for company reimbursement',
    senderEmail: 'tom.baker@corporatex.com',
    senderName: 'Tom Baker',
    category: 'GENERAL_QUESTION' as const,
    status: 'RESOLVED' as const,
    body: 'I need a proper VAT invoice for my purchase to submit to my company for reimbursement. The receipt I received by email does not include our company name or VAT number.',
  },
  {
    subject: 'Subtitles not available in Spanish',
    senderEmail: 'elena.garcia@gmail.com',
    senderName: 'Elena Garcia',
    category: 'GENERAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'I noticed that Spanish subtitles are listed as available for the Data Science course but they are not showing up for me. English subtitles work fine.',
  },
  {
    subject: 'Refund for accidental purchase',
    senderEmail: 'noah.smith@gmail.com',
    senderName: 'Noah Smith',
    category: 'REFUND_REQUEST' as const,
    status: 'OPEN' as const,
    body: 'I accidentally purchased the same course twice. I already own it from last year. Please refund the second purchase made today. Order #ORD-9934.',
  },
  {
    subject: 'Progress bar stuck at 95%',
    senderEmail: 'aisha.johnson@yahoo.com',
    senderName: 'Aisha Johnson',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'I have watched every single video and completed every quiz but my progress is stuck at 95%. The certificate button is still greyed out. Please help.',
  },
  {
    subject: 'Can I access courses offline?',
    senderEmail: 'hugo.silva@protonmail.com',
    senderName: 'Hugo Silva',
    category: 'GENERAL_QUESTION' as const,
    status: 'CLOSED' as const,
    body: 'I travel a lot and often have no internet connection. Is there a way to download the video lectures for offline viewing? I could not find this option in the app.',
  },
  {
    subject: 'Payment failed but card was charged',
    senderEmail: 'mei.chen@outlook.com',
    senderName: 'Mei Chen',
    category: 'REFUND_REQUEST' as const,
    status: 'OPEN' as const,
    body: 'The checkout page showed a payment error and told me to try again, but my bank shows a pending charge. I do not have access to the course. Please clarify.',
  },
  {
    subject: 'Video quality very poor on 4K screen',
    senderEmail: 'james.wilson@gmail.com',
    senderName: 'James Wilson',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'RESOLVED' as const,
    body: 'The maximum video resolution available is 1080p which looks blurry on my 4K monitor. Do you plan to offer 4K video quality? Other platforms support this.',
  },
  {
    subject: 'Wrong course content in module 2',
    senderEmail: 'sara.nguyen@gmail.com',
    senderName: 'Sara Nguyen',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'Module 2 of the Node.js course appears to contain videos from a different course about databases. The titles do not match the content shown.',
  },
  {
    subject: 'Group discount for our bootcamp',
    senderEmail: 'derek.ross@codeacademy.io',
    senderName: 'Derek Ross',
    category: 'GENERAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'We are running a coding bootcamp with 30 students. Do you offer group or bulk purchase discounts? We are interested in the Full Stack Developer bundle.',
  },
  {
    subject: 'Account locked after too many login attempts',
    senderEmail: 'anna.kowalski@wp.pl',
    senderName: 'Anna Kowalski',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'RESOLVED' as const,
    body: 'I forgot my password and tried to log in several times. Now my account appears to be locked. The reset password email is not arriving either. Please unlock my account.',
  },
  {
    subject: 'Typo in course code example',
    senderEmail: 'ben.harris@hotmail.com',
    senderName: 'Ben Harris',
    category: null,
    status: 'OPEN' as const,
    body: 'In lecture 12 of the Python course, the code snippet on slide 4 has a typo: "pritn" instead of "print". Minor but confusing for beginners.',
  },
  {
    subject: 'Certificate name spelling mistake',
    senderEmail: 'yuki.tanaka@docomo.ne.jp',
    senderName: 'Yuki Tanaka',
    category: 'GENERAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'My completion certificate shows my name as "Yuki Tanaki" instead of "Yuki Tanaka". Could you please reissue it with the correct spelling?',
  },
  {
    subject: 'Mobile app crashes on Android 14',
    senderEmail: 'omar.hassan@gmail.com',
    senderName: 'Omar Hassan',
    category: 'TECHNICAL_QUESTION' as const,
    status: 'OPEN' as const,
    body: 'The Android app crashes immediately after the splash screen on my Pixel 8 running Android 14. I have tried reinstalling twice. The web version works fine.',
  },
]

async function main() {
  for (const t of TICKETS) {
    const isResolved = t.status === 'RESOLVED' || t.status === 'CLOSED';
    const ticket = await prisma.ticket.create({
      data: {
        subject: t.subject,
        body: t.body,
        senderEmail: t.senderEmail,
        senderName: t.senderName,
        category: t.category,
        status: t.status,
        resolvedAt: isResolved ? new Date() : undefined,
      },
    })
    console.log(`Created ticket #${ticket.id}: ${t.subject}`)
  }
}

main().catch(console.error).finally(() => prisma.$disconnect())
