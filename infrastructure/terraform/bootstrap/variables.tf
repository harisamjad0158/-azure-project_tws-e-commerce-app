variable "subscription_id" {
  description = "Target Azure subscription ID"
  type        = string
}

variable "location" {
  description = "Azure deployment region"
  type        = string
  default     = "westeurope"
}

variable "tags" {
  description = "Common infrastructure tags"
  type        = map(string)

  default = {
    Project     = "EasyShop"
    Environment = "dev"
    ManagedBy   = "Terraform"
    Purpose     = "DevSecOps-Lab"
  }
}

variable "storage_location" {
  description = "Validated Azure region for Terraform state storage"
  type        = string
  default     = "germanywestcentral"
}
