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
]

async function main() {
  for (const t of TICKETS) {
    const ticket = await prisma.ticket.create({
      data: {
        subject: t.subject,
        senderEmail: t.senderEmail,
        senderName: t.senderName,
        category: t.category,
        status: t.status,
        messages: {
          create: { body: t.body, fromEmail: t.senderEmail },
        },
      },
    })
    console.log(`Created ticket #${ticket.id}: ${t.subject}`)
  }
}

main().catch(console.error).finally(() => prisma.$disconnect())
