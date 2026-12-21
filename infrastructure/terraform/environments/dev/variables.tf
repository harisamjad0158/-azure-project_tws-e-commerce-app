variable "subscription_id" {
  description = "Target Azure subscription"
  type        = string
}

variable "project_name" {
  description = "Project resource naming prefix"
  type        = string
  default     = "easyshop"
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "dev"
}
