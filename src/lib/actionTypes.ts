export const ACTION_TYPES = {
  // User assigns reply to themselves
  SELF_ASSIGN: 'self_assign',
  
  // User forwards reply to sales team
  FORWARD_TO_SALES: 'forward_to_sales',
  
  // User rejects the property
  REJECT: 'rejected',
  
  // User skips/marks as already on platform
  SKIP: 'skipped',
  ALREADY_ON_ALOHA: 'already_on_aloha',
  
  // Auto-detected as autoresponder
  AUTORESPONDER: 'marked_autoresponder',
  
  // Sales rep assigned via lead flow automation
  SALES_REP_ASSIGNED: 'sales_rep_assigned',
  
  // Lead Flow Webhook tracking
  LEAD_FLOW_WEBHOOK_SENT: 'lead_flow_webhook_sent',
  LEAD_FLOW_WEBHOOK_FAILED: 'lead_flow_webhook_failed',
  LEAD_FLOW_WEBHOOK_RESENT: 'lead_flow_webhook_resent',
  
  // Property and pipeline tracking
  PROPERTY_CREATED: 'property_created',
  PROPERTY_LINKED_TO_REPLY: 'property_linked_to_reply',
  PIPELINE_STATUS_CHANGED: 'pipeline_status_changed',
  PROPERTY_VIEWED: 'property_viewed',
  
  // Conversion tracking
  CONVERTED_TO_LIVE: 'converted_to_live',
  
  // Admin repair tracking
  REPLY_REPAIRED: 'reply_repaired',
} as const;

export type ActionType = typeof ACTION_TYPES[keyof typeof ACTION_TYPES];
