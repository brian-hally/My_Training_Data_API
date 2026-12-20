variable "aws_region" {
  description = "AWS region for all resources. Pick one where Bedrock Claude is enabled for your account."
  type        = string
  default     = "eu-west-1"
}

variable "app_name" {
  description = "Prefix for resource names."
  type        = string
  default     = "training-data"
}

variable "owner_email" {
  description = "Your email. This is the only user allowed to log in."
  type        = string
}

variable "domain_name" {
  description = "Public hostname for the app, e.g. training.example.com. Must point at the load balancer (CNAME)."
  type        = string
}

variable "certificate_arn" {
  description = "ACM certificate ARN in the same region, covering domain_name."
  type        = string
}

variable "cognito_domain_prefix" {
  description = "Globally unique prefix for the Cognito hosted login domain."
  type        = string
}

variable "allowed_cidrs" {
  description = "CIDRs allowed to reach the load balancer. Default is open, with Cognito as the gate. Narrow this to your home IP for a second layer."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "table_name" {
  description = "DynamoDB table name."
  type        = string
  default     = "training-data"
}

variable "image_tag" {
  description = "Container image tag to deploy from ECR."
  type        = string
  default     = "latest"
}

variable "bedrock_model_id" {
  description = "Bedrock model or inference-profile ID for Claude, as enabled in your account."
  type        = string
  default     = "eu.anthropic.claude-sonnet-4-6"
}

variable "garmin_base_url" {
  description = "Garmin API base URL. Verify against the Garmin developer portal for your program tier."
  type        = string
  default     = "https://apis.garmin.com/wellness-api/rest"
}

variable "task_cpu" {
  description = "Fargate CPU units per task (256 = 0.25 vCPU)."
  type        = number
  default     = 512
}

variable "task_memory" {
  description = "Fargate memory in MiB per task."
  type        = number
  default     = 1024
}

variable "min_tasks" {
  description = "Minimum running tasks. Set to 1 to keep the app warm, or 0 to stop it entirely when idle (ALB will then return 503 until you scale up)."
  type        = number
  default     = 1
}

variable "max_tasks" {
  description = "Maximum tasks autoscaling may run."
  type        = number
  default     = 3
}
