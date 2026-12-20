output "app_url" {
  description = "Open this after creating the DNS record."
  value       = "https://${var.domain_name}"
}

output "alb_dns_name" {
  description = "Point your DNS CNAME for domain_name at this value."
  value       = aws_lb.main.dns_name
}

output "ecr_repository_url" {
  description = "Push the backend image here."
  value       = aws_ecr_repository.app.repository_url
}

output "garmin_webhook_url" {
  description = "Register this URL with Garmin (append the token you stored in the webhook secret)."
  value       = "https://${var.domain_name}/api/garmin/webhook?token=<GARMIN_WEBHOOK_SECRET>"
}

output "table_name" {
  value = aws_dynamodb_table.training.name
}
