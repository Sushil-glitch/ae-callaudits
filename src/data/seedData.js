// Pre-loaded demo data for presentation
const today = new Date().toISOString().slice(0, 10)

const SEED_DATA = {
  [`Sushil_${today}`]: {
    slots: {
      s1: {
        status: 'submitted',
        data: { totalCalls: '45', answered: '32', converted: '12', unanswered: '8', ignored: '5', salesPoints: '6' },
        missReason: '',
        missApproved: null,
        at: '11:12 AM'
      },
      s2: {
        status: 'submitted',
        data: { totalCalls: '38', answered: '28', converted: '9', unanswered: '6', ignored: '4', salesPoints: '4' },
        missReason: '',
        missApproved: null,
        at: '2:10 PM'
      },
      s3: {
        status: 'pending',
        data: {},
        missReason: '',
        missApproved: null
      },
      s4: {
        status: 'pending',
        data: {},
        missReason: '',
        missApproved: null
      }
    },
    followups: [
      { contact: 'Ramesh Kumar', notes: 'Interested in premium plan, call back at 5 PM', status: 'Pending', at: '11:30 AM' },
      { contact: 'Priya Sharma', notes: 'Requested brochure via email', status: 'Completed', at: '2:15 PM' },
      { contact: 'Vikram Singh', notes: 'Will discuss with partner, follow up tomorrow', status: 'Pending', at: '2:40 PM' }
    ],
    escalations: [],
    triggers: []
  },
  [`Teja_${today}`]: {
    slots: {
      s1: {
        status: 'submitted',
        data: { totalCalls: '52', answered: '40', converted: '15', unanswered: '7', ignored: '5', salesPoints: '8' },
        missReason: '',
        missApproved: null,
        at: '11:08 AM'
      },
      s2: {
        status: 'missed',
        data: {},
        missReason: 'Client meeting ran over schedule, could not complete audit in time.',
        missApproved: null
      },
      s3: {
        status: 'pending',
        data: {},
        missReason: '',
        missApproved: null
      },
      s4: {
        status: 'pending',
        data: {},
        missReason: '',
        missApproved: null
      }
    },
    followups: [
      { contact: 'Anil Mehta', notes: 'Wants demo next week', status: 'Pending', at: '11:20 AM' },
      { contact: 'Sunita Reddy', notes: 'Signed up for trial', status: 'Completed', at: '11:45 AM' }
    ],
    escalations: [],
    triggers: []
  }
}

export function loadSeedData() {
  const existing = localStorage.getItem('af_data')
  if (!existing || Object.keys(JSON.parse(existing)).length === 0) {
    localStorage.setItem('af_data', JSON.stringify(SEED_DATA))
  }
}

export default SEED_DATA
